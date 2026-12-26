// The picker on the server: `PickerStore` (server-local: the picked boards, the issues already told of, and the loop)
// and `Picker` (the contract a session's worker registers a board through). One picked board per row: its workspace,
// the repository its work is for, the Pi session told. Every few seconds the loop lists the board's `dejan.todos.issue`
// things (the things layer as the server) and, when one appears that no session was told of yet, sends it into the
// session's main conversation as a plugin input (`SessionControl.send`, author plugin `dejan.review`, name Review):
// the session's agent reads the issue and, when it is in `todo`, starts the work (`dejan__review__work__start`) and
// moves the issue to `in-progress` (`dejan__todos__issue__move`). `unpick` stops a board and forgets what was told.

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
	type PiRoamPrincipal,
	query,
	type SessionId,
	str,
	ThingsList,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { SessionControl } from "@earendil-works/pi-roam/v1/sessions";
import { Picker, type PickRow } from "./contract.ts";
import { reviewPlugin } from "./plugin.ts";
import { sleep } from "./tmux.ts";

/** One row per picked board: the key is the board's workspace id. */
const Pickers = reviewPlugin.table("pickers", {
	version: 1,
	columns: { board: str(), repo: str(), session: str() },
	key: ["board"],
});

/** One row per issue a session was told of: the key is the issue thing's id. */
const Picked = reviewPlugin.table("picked", {
	version: 1,
	columns: { issue: str(), board: str(), at: str() },
	key: ["issue"],
});

/** The todos plugin's issue kind, as the things layer names it. */
const ISSUE_KIND = "dejan.todos.issue" as KindName;

/** The picker's own store on the server: the picked boards and their writes. Server only. */
const PickerStore = reviewPlugin.local("picker-store", {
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

/** The issues a board has now, as the things layer lists them (as the server), or why not. */
async function issuesOn(
	runtime: { readonly value: ServerRuntime },
	board: string,
	ctx: Context,
): Promise<{ thing: string; name: string }[] | undefined> {
	try {
		return await runtime.value.host.root(async (root) => {
			const things = await root.get(ThingsList, {
				workspace: board as WorkspaceId,
				kind: ISSUE_KIND,
				from: "",
			});
			try {
				const listed = await things.list.watch(root);
				await listed.stop();
				return listed.value.rows
					.filter((row) => row.kind === ISSUE_KIND && row.available)
					.map((row) => ({ thing: row.thing, name: row.name }));
			} finally {
				things.release();
			}
		}, ctx);
	} catch (error) {
		if (!ctx.abortSignal?.aborted) console.warn("review: listing the issues on a board:", error);
		return undefined;
	}
}

/** Admits a session's worker with its session; anyone else is denied: the picked boards are the session agents'. */
function workerOnly(_params: object, principal: PiRoamPrincipal) {
	return constant(
		principal.kind === "worker" ? allow({ session: principal.session }) : deny("review: a session's agents only"),
	);
}

/** Serves `PickerStore` and `Picker` on `host`. */
export function servePicker(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(PickerStore, (_params, self) => {
		const pickers = self.table(Pickers);
		const picked = self.table(Picked);
		const runtime = self.registry(ServerRuntime);

		/** One look at every picked board: tells a session of each issue not told of yet. */
		const tick = async (ctx: Context): Promise<void> => {
			const rows = await self.tx(async (tx) => (await tx.page(pickers, query(Pickers), ROWS_MAX)).items, ctx);
			for (const row of rows) {
				if (ctx.abortSignal?.aborted) return;
				const issues = await issuesOn(runtime, row.board, ctx);
				if (issues === undefined) continue;
				for (const issue of issues) {
					if (ctx.abortSignal?.aborted) return;
					try {
						const told = await self.tx(
							async (tx) => (await tx.get(picked, { issue: issue.thing })) !== undefined,
							ctx,
						);
						if (told) continue;
						// Told first (the request id makes a resend one input), then kept as told.
						await runtime.value.host.root(async (root) => {
							const control = await root.get(SessionControl, { session: row.session as SessionId });
							await control.send(
								{
									text: issueText(row, issue),
									author: { kind: "plugin", plugin: reviewPlugin.name, name: "Review" },
									requestId: `pickup:${issue.thing}`,
									whenBusy: "followUp",
								},
								root,
							);
						}, ctx);
						await self.tx(async (tx) => {
							tx.put(picked, { issue: issue.thing, board: row.board, at: new Date().toISOString() });
						}, ctx);
					} catch (error) {
						if (!ctx.abortSignal?.aborted) console.warn("review: telling a session of an issue:", error);
					}
				}
			}
		};

		self.onLive(async (ctx) => {
			while (!ctx.abortSignal?.aborted) {
				await tick(ctx).catch((error) => {
					if (!ctx.abortSignal?.aborted) console.warn("review: picking from the boards:", error);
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

/** The issue a picked board reports, as the session's agent receives it. */
function issueText(row: PickRow, issue: { thing: string; name: string }): string {
	return [
		`A new issue appeared on the Todos board \`${row.board}\`: \`${issue.name}\` (issue \`${issue.thing}\`).`,
		"",
		`Read it with \`dejan__todos__issue__read({ issue: "${issue.thing}" })\`. If it is in \`todo\`, start it: ` +
			`\`dejan__review__work__start({ repo: "${row.repo}", branch: <short branch name>, prompt: <the issue, what ` +
			`to do and what to report back>, issue: "${issue.thing}" })\`, then move it to \`in-progress\` with ` +
			"`dejan__todos__issue__move`. If it is not in `todo` (backlog, in-progress, review, done), say so in one " +
			"line and do nothing else.",
	].join("\n");
}
