// The picker on the server: `PickerStore` (server-local: the picked boards, the last status seen of each issue, and the
// loop) and `Picker` (the contract a session's worker registers a board through). One picked board per row: its
// workspace, the repository its work is for, the Pi session told. Every few seconds the loop:
// - gives every project that has a Todos board a worker: a session named `Worker` under the project (made when it is
//   not there), Participant at the project for its agents, and a picker row for the board pointing at it — no setup by
//   a person;
// - lists the picked board's `dejan.todos.issue` things (the things layer as the server), reads each one's `status`
//   (the todos plugin's issue kind), and tells the worker session: a new issue on the board, with its status, to
//   define and refine it; an issue moved to `todo`, to schedule the work (`dejan__worker__work__start`) and move it to
//   `in-progress`.
// Each message is a plugin input in the session's main conversation (`SessionControl.send`, author plugin
// `dejan.worker`, name Worker). `unpick` stops a board and forgets what it told.

import {
	allow,
	arr,
	type Context,
	constant,
	deny,
	eq,
	type FacetHost,
	type KindName,
	method,
	obj,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	query,
	type SessionId,
	str,
	ThingsList,
	Workspace,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { SessionControl } from "@earendil-works/pi-roam/v1/sessions";
import { IssueKind, type Status } from "../todos/contract.ts";
import { Picker, type PickRow } from "./contract.ts";
import { workerPlugin } from "./plugin.ts";
import { sleep } from "./tmux.ts";

/** One row per picked board: the key is the board's workspace id. */
const Pickers = workerPlugin.table("pickers", {
	version: 1,
	columns: { board: str(), repo: str(), session: str() },
	key: ["board"],
});

/** One row per issue the session was told of: the key is the issue thing's id and `status` the last one seen. */
const Picked = workerPlugin.table("picked", {
	version: 1,
	columns: { issue: str(), board: str(), status: str() },
	key: ["issue"],
});

/** The picker's own store on the server: the picked boards and their writes. Server only. */
const PickerStore = workerPlugin.local("picker-store", {
	version: 1,
	params: {},
	members: {
		/** Picks board `board` for Pi session `session`, for work in repository `repo`. */
		pick: method(obj({ board: str(), repo: str(), session: str() })),
		/** Stops picking board `board` and forgets the issues told of on it. */
		unpick: method(obj({ board: str() })),
		/** Lists the picked boards. */
		list: method(obj({}), arr(obj({ board: str(), repo: str(), session: str() }))),
	},
});

/** How often the loop looks at the picked boards. */
const POLL_MS = 5_000;

/** The most rows a list or a tick reads. */
const ROWS_MAX = 256;

/** The name of the worker session the loop makes under a project that has a board. */
const WORKER_NAME = "Worker";

/** Every this many ticks, the loop gives projects without a picked board their worker. */
const PROVISION_EVERY = 6;

/** One project with its boards and its worker sessions, as the loop finds them. */
type FoundProject = {
	readonly project: WorkspaceId;
	readonly boards: WorkspaceId[];
	readonly workers: WorkspaceId[];
};

/** One issue of a board as the loop sees it: its thing, name and status. */
type IssueOnBoard = { readonly thing: string; readonly name: string; readonly status: Status };

/** Reads a reference's followed list of children once and lets it go. */
async function childrenOf(
	root: Parameters<Parameters<ServerRuntime["host"]["root"]>[0]>[0],
	workspace: WorkspaceId,
): Promise<readonly { readonly workspace: WorkspaceId; readonly kind: KindName; readonly name: string }[]> {
	const ref = await root.get(Workspace, { workspace });
	try {
		const watched = await ref.children.watch(root);
		await watched.stop();
		return watched.value.rows;
	} finally {
		ref.release();
	}
}

/** The projects under Pi (children of Root), with the Todos boards and `Worker` sessions they hold. */
async function projectsFound(runtime: { readonly value: ServerRuntime }, ctx: Context): Promise<FoundProject[]> {
	return runtime.value.host.root(async (root) => {
		const found: FoundProject[] = [];
		for (const top of await childrenOf(root, PI_WORKSPACE)) {
			if (top.kind !== "pi.coding.project") continue;
			const kids = await childrenOf(root, top.workspace);
			found.push({
				project: top.workspace,
				boards: kids.filter((kid) => kid.kind === "dejan.todos.board").map((kid) => kid.workspace),
				workers: kids
					.filter((kid) => kid.kind === "pi.sessions.session" && kid.name === WORKER_NAME)
					.map((kid) => kid.workspace),
			});
		}
		return found;
	}, ctx);
}

/** Makes a `Worker` session under `project`, as the server; answers its workspace id. */
async function makeWorker(
	runtime: { readonly value: ServerRuntime },
	project: WorkspaceId,
	ctx: Context,
): Promise<WorkspaceId | undefined> {
	return runtime.value.host.root(async (root) => {
		const ref = await root.get(Workspace, { workspace: project });
		try {
			if (ref.makeWorkspace === undefined) {
				console.warn("worker: the server may not make a session under a project");
				return undefined;
			}
			const made = await ref.makeWorkspace(
				{ kind: "pi.sessions.session" as KindName, name: WORKER_NAME, input: {} },
				root,
			);
			return made.workspace;
		} finally {
			ref.release();
		}
	}, ctx);
}

/** Gives `worker`'s agents Participant at `project`, as the server. */
async function shareProject(
	runtime: { readonly value: ServerRuntime },
	project: WorkspaceId,
	worker: WorkspaceId,
	ctx: Context,
): Promise<void> {
	await runtime.value.host.root(async (root) => {
		const ref = await root.get(Workspace, { workspace: project });
		try {
			if (ref.setRole === undefined) {
				console.warn("worker: the server may not share a project");
				return;
			}
			await ref.setRole({ party: { kind: "agent", session: worker as SessionId }, role: "participant" }, root);
		} finally {
			ref.release();
		}
	}, ctx);
}

/** The issues a board has now, with their statuses, as the things layer lists them (as the server), or undefined. */
async function issuesOn(
	runtime: { readonly value: ServerRuntime },
	board: string,
	ctx: Context,
): Promise<IssueOnBoard[] | undefined> {
	try {
		return await runtime.value.host.root(async (root) => {
			const things = await root.get(ThingsList, {
				workspace: board as WorkspaceId,
				kind: IssueKind.name,
				from: "",
			});
			try {
				const listed = await things.list.watch(root);
				await listed.stop();
				const rows = listed.value.rows.filter((row) => row.kind === IssueKind.name && row.available);
				const issues: IssueOnBoard[] = [];
				for (const row of rows) {
					const issue = await root.get(IssueKind.contract, {
						workspace: (row.from ?? board) as WorkspaceId,
						thing: row.thing,
					});
					try {
						const status = issue.status?.value;
						if (status !== undefined) issues.push({ thing: row.thing, name: row.name, status });
					} finally {
						issue.release();
					}
				}
				return issues;
			} finally {
				things.release();
			}
		}, ctx);
	} catch (error) {
		if (!ctx.abortSignal?.aborted) console.warn("worker: listing the issues on a board:", error);
		return undefined;
	}
}

/** Admits a session's worker with its session; anyone else is denied: the picked boards are the session agents'. */
function workerOnly(_params: object, principal: PiRoamPrincipal) {
	return constant(
		principal.kind === "worker" ? allow({ session: principal.session }) : deny("worker: a session's agents only"),
	);
}

/** Serves `PickerStore` and `Picker` on `host`. */
export function servePicker(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(PickerStore, (_params, self) => {
		const pickers = self.table(Pickers);
		const picked = self.table(Picked);
		const runtime = self.registry(ServerRuntime);

		/** Gives every project with a Todos board its worker session and its picker row (once per board). */
		const provision = async (ctx: Context): Promise<void> => {
			const projects = await projectsFound(runtime, ctx);
			for (const found of projects) {
				for (const board of found.boards) {
					if (ctx.abortSignal?.aborted) return;
					try {
						const known = await self.tx(async (tx) => (await tx.get(pickers, { board })) !== undefined, ctx);
						if (known) continue;
						const worker = found.workers[0] ?? (await makeWorker(runtime, found.project, ctx));
						if (worker === undefined) continue;
						await shareProject(runtime, found.project, worker, ctx);
						await self.tx(async (tx) => {
							tx.put(pickers, { board, repo: "", session: worker });
						}, ctx);
					} catch (error) {
						if (!ctx.abortSignal?.aborted) console.warn("worker: giving a project its worker:", error);
					}
				}
			}
		};

		/** Sends `text` into session `session`'s main conversation, as the plugin's input `requestId` places once. */
		const tell = async (session: string, requestId: string, text: string, ctx: Context): Promise<void> => {
			await runtime.value.host.root(async (root) => {
				const control = await root.get(SessionControl, { session: session as SessionId });
				await control.send(
					{
						text,
						author: { kind: "plugin", plugin: workerPlugin.name, name: "Worker" },
						requestId,
						whenBusy: "followUp",
					},
					root,
				);
			}, ctx);
		};

		/** One look at every picked board: tells a session of a new issue or one moved to `todo`. */
		const tick = async (ctx: Context): Promise<void> => {
			const rows = await self.tx(async (tx) => (await tx.page(pickers, query(Pickers), ROWS_MAX)).items, ctx);
			for (const row of rows) {
				if (ctx.abortSignal?.aborted) return;
				const issues = await issuesOn(runtime, row.board, ctx);
				if (issues === undefined) continue;
				for (const issue of issues) {
					if (ctx.abortSignal?.aborted) return;
					try {
						const known = await self.tx(async (tx) => tx.get(picked, { issue: issue.thing }), ctx);
						const first = known === undefined;
						if (!first && known.status === issue.status) continue;
						// The message first (its request id makes a resend one input), then the status kept as seen.
						if (first) {
							await tell(
								row.session,
								`pickup:${issue.thing}:${issue.status}`,
								issue.status === "todo" ? todoText(row, issue) : newIssueText(row, issue),
								ctx,
							);
						} else if (issue.status === "todo") {
							await tell(row.session, `pickup:${issue.thing}:todo:${Date.now()}`, todoText(row, issue), ctx);
						}
						await self.tx(async (tx) => {
							if (first) tx.put(picked, { issue: issue.thing, board: row.board, status: issue.status });
							else tx.update(picked, { issue: issue.thing }, { status: issue.status });
						}, ctx);
					} catch (error) {
						if (!ctx.abortSignal?.aborted) console.warn("worker: telling a session of an issue:", error);
					}
				}
			}
		};

		self.onLive(async (ctx) => {
			let round = 0;
			while (!ctx.abortSignal?.aborted) {
				if (round % PROVISION_EVERY === 0) {
					await provision(ctx).catch((error) => {
						if (!ctx.abortSignal?.aborted) console.warn("worker: provisioning projects:", error);
					});
				}
				round += 1;
				await tick(ctx).catch((error) => {
					if (!ctx.abortSignal?.aborted) console.warn("worker: picking from the boards:", error);
				});
				await sleep(POLL_MS, ctx).catch(() => {});
			}
		});

		return {
			pick: async ({ board, repo, session }, ctx) =>
				self.tx(async (tx) => {
					tx.put(pickers, { board, repo, session });
					return null;
				}, ctx),
			unpick: async ({ board }, ctx) =>
				self.tx(async (tx) => {
					tx.delete(pickers, { board });
					tx.deleteWhere(picked, (row) => eq(row.board, board));
					return null;
				}, ctx),
			list: async (_args, ctx) =>
				self.tx(
					async (tx) =>
						(await tx.page(pickers, query(Pickers), ROWS_MAX)).items.map((row) => ({
							board: row.board,
							repo: row.repo,
							session: row.session,
						})),
					ctx,
				),
		};
	});

	host.serve(
		Picker,
		(_params, _principal, { session: asking }, self) => {
			const store = self.get(PickerStore, {});
			return {
				pick: async ({ board, repo }, ctx) => store.pick({ board, repo, session: asking }, ctx),
				unpick: async ({ board }, ctx) => store.unpick({ board }, ctx),
				list: async (_args, ctx) => store.list({}, ctx),
			};
		},
		{ admit: workerOnly },
	);
}

/** A new issue on a picked board, as the session's agent receives it. */
function newIssueText(row: PickRow, issue: IssueOnBoard): string {
	return [
		`A new issue appeared on the Todos board \`${row.board}\`: \`${issue.name}\` (issue \`${issue.thing}\`), in \`${issue.status}\`.`,
		"",
		`Read it with \`dejan__todos__issue__read({ issue: "${issue.thing}" })\` and refine it (description, priority) when it needs it.`,
		"The work starts when the issue is moved to `todo`.",
	].join("\n");
}

/** An issue moved to `todo` on a picked board, as the session's agent receives it. */
function todoText(row: PickRow, issue: IssueOnBoard): string {
	const repo = row.repo === "" ? "" : `repo: "${row.repo}", `;
	return [
		`The issue \`${issue.name}\` (issue \`${issue.thing}\`) on the Todos board \`${row.board}\` is in \`todo\`: schedule the work.`,
		"",
		`Refine it first when it needs it (\`dejan__todos__issue__read\`, \`dejan__todos__issue__set_description\`), then ` +
			`start the work: \`dejan__worker__work__start({ ${repo}branch: <short branch name>, prompt: <the issue, what ` +
			`to do and what to report back>, issue: "${issue.thing}" })\`, and move the issue to \`in-progress\` with ` +
			"`dejan__todos__issue__move` and assign it (`dejan__todos__issue__assign`). The coding agent's reports come " +
			"back to this session; the review loop is `dejan.review:review-loop`.",
	].join("\n");
}
