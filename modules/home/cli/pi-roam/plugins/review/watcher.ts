// The watcher on the server: `WatcherStore` (server-local, the watch table and the loop) and `Watcher` (the contract a
// session's worker adds and removes watches through). One watch per work item whose coding agent's reports are told to
// the work item's Pi session. The loop reads the watched coding agents' newest messages from their pi session files on
// This device (`NodeExecutionEnv`) and, when one ends a turn with a message and no tool call (it reports back or asks),
// sends the report into the session's main conversation as a plugin input (`SessionControl.send`, author plugin
// `dejan.review`, name Review), which starts the session's agent on the review loop (`docs/review-loop.md`). The row
// keeps the time of the last told message, so a report is told once; a watch whose tmux session is gone is skipped.

import {
	allow,
	arr,
	type Context,
	constant,
	deny,
	type FacetHost,
	method,
	obj,
	type PiRoamPrincipal,
	query,
	type SessionId,
	str,
} from "@earendil-works/pi-roam/v1";
import { NodeExecutionEnv, ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { SessionControl } from "@earendil-works/pi-roam/v1/sessions";
import { Watcher, type WatchRow } from "./contract.ts";
import { readTranscript, type TranscriptMessage } from "./pi-session.ts";
import { reviewPlugin } from "./plugin.ts";
import { sleep, tmux } from "./tmux.ts";

/** One row per watched work item: the key is the work item's id. */
const Watches = reviewPlugin.table("watches", {
	version: 1,
	columns: { work: str(), tmux: str(), folder: str(), session: str(), seenAt: str() },
	key: ["work"],
});

/** The watcher's own store on the server: the watch list, its writes and reads. Server only. */
const WatcherStore = reviewPlugin.local("watcher-store", {
	version: 1,
	params: {},
	members: {
		/** Starts (or restarts) watching work item `work` for Pi session `session`; its cursor starts at the newest report now. */
		watch: method(obj({ work: str(), tmux: str(), folder: str(), session: str() })),
		/** Stops watching work item `work`. */
		unwatch: method(obj({ work: str() })),
		/** Lists the watches. */
		list: method(obj({}), arr(obj({ work: str(), tmux: str(), folder: str(), session: str(), seenAt: str() }))),
	},
});

/** How often the loop looks at the watched coding agents. */
const POLL_MS = 5_000;

/** The most watch rows a list or a tick reads. */
const WATCHES_MAX = 256;

/** The most of a coding agent's report kept in the told message. */
const REPORT_MAX = 6_000;

/** The coding agent's report as the session's agent receives it. */
function reportText(row: WatchRow, final: TranscriptMessage): string {
	const text =
		final.text.length > REPORT_MAX ? `${final.text.slice(0, REPORT_MAX)}\n…(cut: the report is longer)` : final.text;
	return [
		`The coding agent in tmux session \`${row.tmux}\` reported back (work item \`${row.work}\`, worktree \`${row.folder}\`):`,
		"",
		text,
		"",
		"Continue the review (`dejan.review:review-loop`): gather the evidence with `dejan__review__work__evidence`, " +
			"check this report against it and the repository's rules and lessons, then record the review " +
			"(`dejan__review__review__record`), send fixes with `dejan__review__tools__send`, or ask the person what " +
			"they decide.",
	].join("\n");
}

/** The newest assistant message that ended a turn: text, no tool call. */
function finalMessage(messages: readonly TranscriptMessage[]): TranscriptMessage | undefined {
	return [...messages]
		.reverse()
		.find((message) => message.role === "assistant" && message.tools.length === 0 && message.text.trim() !== "");
}

/** Admits a session's worker with its session; anyone else is denied: the watch list is the session agents'. */
function workerOnly(_params: object, principal: PiRoamPrincipal) {
	return constant(
		principal.kind === "worker" ? allow({ session: principal.session }) : deny("review: a session's agents only"),
	);
}

/** Serves `WatcherStore` and `Watcher` on `host`. */
export function serveWatcher(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(WatcherStore, (_params, self) => {
		const watches = self.table(Watches);
		const runtime = self.registry(ServerRuntime);
		const env = new NodeExecutionEnv({ cwd: "/" });

		/** Tells one watch's session its coding agent reported `final`, once. */
		const tell = async (row: WatchRow, final: TranscriptMessage, ctx: Context): Promise<void> => {
			await runtime.value.host.root(async (root) => {
				const control = await root.get(SessionControl, { session: row.session as SessionId });
				await control.send(
					{
						text: reportText(row, final),
						author: { kind: "plugin", plugin: reviewPlugin.name, name: "Review" },
						requestId: `${row.work}:${final.at}`,
						whenBusy: "followUp",
					},
					root,
				);
			}, ctx);
			await self.tx(async (tx) => {
				tx.update(watches, { work: row.work }, { seenAt: final.at });
			}, ctx);
		};

		/** One look at every watch: tells a session whose coding agent reported since the last told message. */
		const tick = async (ctx: Context): Promise<void> => {
			const rows = await self.tx(async (tx) => (await tx.page(watches, query(Watches), WATCHES_MAX)).items, ctx);
			for (const row of rows) {
				if (ctx.abortSignal?.aborted) return;
				try {
					const alive = await tmux(env, ["has-session", "-t", row.tmux], ctx);
					if (alive.exitCode !== 0) continue;
					const got = await readTranscript(env, row.folder, 20, ctx);
					if (!got.ok) continue;
					const final = finalMessage(got.messages);
					if (final === undefined || final.at <= row.seenAt) continue;
					await tell(row, final, ctx);
				} catch (error) {
					if (!ctx.abortSignal?.aborted) console.warn("review: watching a coding agent:", error);
				}
			}
		};

		self.onLive(async (ctx) => {
			while (!ctx.abortSignal?.aborted) {
				await tick(ctx).catch((error) => {
					if (!ctx.abortSignal?.aborted) console.warn("review: watching coding agents:", error);
				});
				await sleep(POLL_MS, ctx).catch(() => {});
			}
		});

		return {
			watch: async ({ work, tmux: name, folder, session }, ctx) => {
				// The cursor starts at the newest final message now: only what the coding agent says next is told.
				const got = await readTranscript(env, folder, 20, ctx);
				const seenAt = (got.ok ? finalMessage(got.messages)?.at : undefined) ?? "";
				await self.tx(async (tx) => {
					tx.put(watches, { work, tmux: name, folder, session, seenAt });
				}, ctx);
				return null;
			},
			unwatch: async ({ work }, ctx) =>
				self.tx(async (tx) => {
					tx.delete(watches, { work });
					return null;
				}, ctx),
			list: async (_args, ctx) =>
				self.tx(
					async (tx) =>
						(await tx.page(watches, query(Watches), WATCHES_MAX)).items.map((row) => ({
							work: row.work,
							tmux: row.tmux,
							folder: row.folder,
							session: row.session,
							seenAt: row.seenAt,
						})),
					ctx,
				),
		};
	});

	host.serve(
		Watcher,
		(_params, _principal, { session: asking }, self) => {
			const store = self.get(WatcherStore, {});
			return {
				watch: async ({ work, tmux: name, folder }, ctx) =>
					store.watch({ work, tmux: name, folder, session: asking }, ctx),
				unwatch: async ({ work }, ctx) => store.unwatch({ work }, ctx),
				list: async (_args, ctx) => store.list({}, ctx),
			};
		},
		{ admit: workerOnly },
	);
}
