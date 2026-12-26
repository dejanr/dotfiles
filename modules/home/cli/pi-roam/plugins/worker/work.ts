// The agents' work tools (`dejan__worker__work__start`, `__show`, `__set-status`, `__evidence`), behind code mode in
// the namespace `dejan__worker__work`: a work item kind tying a task to a git worktree, a branch and a tmux session;
// `start`, which makes the worktree, the tmux session (`editor` running nvim, `pi` running the pi coding agent) and
// types the handoff prompt into the pi window; and `evidence`, the worktree's git facts and the coding agent's last
// messages for a review. Everything runs as the calling conversation's environment (`api.env`); the work item is
// recorded through the things layer as the session's agents (`makeAsAgents`, `getThingWith`).

import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import type { Context } from "@earendil-works/pi-roam/v1";
import {
	agentTool,
	arr,
	bool,
	described,
	int,
	invalid,
	obj,
	opt,
	str,
	Workspace,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/worker";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import {
	answered,
	defineTool,
	getThingWith,
	MAKER_NOTE,
	makeAsAgents,
	type SessionObjects,
	WORKSPACE_FROM,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { Picker, Watcher, WORK_FIELD_MAX, WorkId, WorkKind, WorkStatus } from "./contract.ts";
import { readTranscript, TranscriptMessage } from "./pi-session.ts";
import { envOf, run, sendText, tmux, tmuxMust, waitUntilQuiet } from "./tmux.ts";

/** The namespace's one line in every request's `codemode` section. */
export const WORK_DESCRIPTION = "Work items: tasks handed to coding agents in their own worktree and tmux session.";

/** What every work tool needs, on demand (`api("dejan__worker__work")`). */
export const WORK_INSTRUCTIONS =
	"`work` comes from `start`'s answer or " +
	`${agentTool(Workspace.name, "things")}. Fields: session (tmux session), folder (worktree), branch, repo, issue, status.`;

/** Where a work item's id comes from, as the tools' descriptions say it. */
const WORK_FROM = `\`work\` from ${agentTool(Workspace.name, "things")} or start's answer`;

/** The work tools of a session's agents. */
export function workTools(here: SessionObjects["here"]) {
	return [startTool(here), showTool(), setStatusTool(), evidenceTool(), watchTool(), pickupTool(), unpickupTool()];
}

/** Runs `git <args>` on the environment's machine. */
function git(env: ExecutionEnv, args: readonly string[], context: Context) {
	return run(env, ["git", ...args], "git", context);
}

/** What `dejan__worker__work__start` answers. */
const StartAnswer = obj({
	work: described(WorkId, "The work item's id."),
	session: described(str(), "The tmux session the coding agent runs in."),
	folder: described(str(), "The worktree folder the tmux session starts in."),
	branch: described(str(), "The branch the worktree has checked out."),
	repo: described(str(), "The git repository the worktree belongs to."),
});

/** `dejan__worker__work__start`: makes the worktree and tmux session and hands the prompt to the coding agent. */
function startTool(here: SessionObjects["here"]) {
	return defineTool({
		name: "start",
		description:
			"Starts a work item: a git worktree at `~/worktrees/<repo>/<branch>`, a tmux session named after the " +
			"worktree with an `editor` window running nvim and a `pi` window running the pi coding agent in the " +
			"worktree, and `prompt` typed into the pi window as its first message. Records a work item of kind " +
			`dejan.worker.work in your session, or in \`workspace\` (${WORKSPACE_FROM}): \`name\` left out is the ` +
			`branch. Answers \`{ work, session, folder, branch, repo }\`. ${MAKER_NOTE}`,
		parameters: obj({
			workspace: opt(WorkspaceId),
			name: opt(described(str({ min: 1, max: WORK_FIELD_MAX }), "The work item's name; left out: the branch.")),
			repo: opt(
				described(
					str({ min: 1, max: 4096 }),
					"The git repository's folder: a full path, or relative to your working folder; left out: your working folder.",
				),
			),
			branch: described(
				str({ min: 1, max: 200 }),
				"The branch to work on; created when it does not exist. Also names the worktree folder " +
					"`~/worktrees/<repo>/<branch>` and the tmux session.",
			),
			prompt: described(
				str({ min: 1, max: 100_000 }),
				"The handoff message typed into the coding agent's `pi` window: the issue, what to do, what to report back.",
			),
			issue: opt(
				described(
					str({ min: 1, max: WORK_FIELD_MAX }),
					"The Todos issue id the work is for; recorded on the work item.",
				),
			),
			base: opt(
				described(str({ min: 1, max: 200 }), "The commit or branch a new branch starts at (default: HEAD)."),
			),
		}),
		structuredOutputSchema: StartAnswer,
		execute: async ({ workspace, name, repo, branch, prompt, issue, base }, api, context) => {
			const env = envOf(api);
			const repoArg = repo === undefined ? env.cwd : isAbsolute(repo) ? repo : resolve(env.cwd, repo);
			const topOut = await git(env, ["-C", repoArg, "rev-parse", "--show-toplevel"], context);
			if (topOut.exitCode !== 0) {
				throw invalid("args", `review: ${repo} is no git repository: ${topOut.stderr.trim() || "exit"}`);
			}
			const top = topOut.stdout.trim();
			const checkRef = await git(env, ["-C", top, "check-ref-format", "--branch", branch], context);
			if (checkRef.exitCode !== 0) throw invalid("args", `review: ${branch} is no valid branch name`);

			const worktreeName = branch.replaceAll("/", "-");
			const folder = join(homedir(), "worktrees", basename(top), worktreeName);
			// The tmux session's name is the worktree folder's: no dot or colon, which tmux refuses in session names.
			const session = worktreeName.replace(/[.:]/g, "-");

			const has = await tmux(env, ["has-session", "-t", session], context);
			if (has.exitCode === 0) throw invalid("args", `review: tmux session ${session} already exists`);

			const exists = await env.exists(folder, context);
			if (exists.ok && exists.value) {
				const listed = await git(env, ["-C", top, "worktree", "list", "--porcelain"], context);
				const isWorktree = listed.stdout.split("\n").some((line) => line.trim() === `worktree ${folder}`);
				if (!isWorktree) throw invalid("args", `review: ${folder} exists and is no worktree of ${top}`);
			} else {
				const made = await env.createDir(dirname(folder), { recursive: true }, context);
				if (!made.ok) throw invalid("args", `review: could not make ${dirname(folder)}: ${made.error.message}`);
				const branchExists =
					(await git(env, ["-C", top, "show-ref", "--verify", "--quiet", `refs/heads/${branch}`], context))
						.exitCode === 0;
				const addArgs = branchExists
					? ["-C", top, "worktree", "add", folder, branch]
					: ["-C", top, "worktree", "add", "-b", branch, folder, ...(base === undefined ? [] : [base])];
				const added = await git(env, addArgs, context);
				if (added.exitCode !== 0) {
					throw invalid("args", `worker: git worktree add failed: ${added.stderr.trim() || "exit"}`);
				}
			}

			// The repository's `.pi/` (its `model.json` for the directory-model extension, skills, extensions) is often not
			// in git: copy what the worktree lacks, so the coding agent starts with the repository's model and resources.
			const piSource = join(top, ".pi");
			const hasPi = await env.exists(piSource, context);
			if (hasPi.ok && hasPi.value) {
				const piDest = join(folder, ".pi");
				const madePi = await env.createDir(piDest, { recursive: true }, context);
				if (!madePi.ok) throw invalid("args", `worker: could not make ${piDest}: ${madePi.error.message}`);
				const copied = await run(env, ["cp", "-a", "-n", `${piSource}/.`, `${piDest}/`], "cp", context);
				if (copied.exitCode !== 0) {
					throw invalid(
						"args",
						`worker: could not copy ${piSource} into the worktree: ${copied.stderr.trim() || "exit"}`,
					);
				}
			}

			// The tmux session, as `t` makes one: `editor` running nvim, then `pi` running the coding agent in the worktree.
			await tmuxMust(
				env,
				`new-session ${session}`,
				["new-session", "-d", "-s", session, "-n", "editor", "-c", folder],
				context,
			);
			await tmuxMust(
				env,
				`send-keys ${session}:editor`,
				["send-keys", "-t", `${session}:editor`, "nvim", "Enter"],
				context,
			);
			await tmuxMust(
				env,
				`new-window ${session}:pi`,
				["new-window", "-t", session, "-n", "pi", "-c", folder, "pi"],
				context,
			);
			const target = `${session}:pi`;
			await waitUntilQuiet(env, target, 20_000, context);
			await sendText(env, target, prompt, true, context);
			// Leave the session on its editor window, as `t` does: attaching lands in nvim, the pi window waits beside it.
			await tmux(env, ["select-window", "-t", `${session}:editor`], context);

			const work = await chord(
				(ctx) =>
					makeAsAgents(
						here,
						workspace,
						WorkKind,
						{
							name: name ?? branch,
							input: {
								session,
								folder,
								branch,
								repo: top,
								...(issue === undefined ? {} : { issue }),
								status: "working",
							},
						},
						ctx,
					),
				context,
			);
			// The session's agent hears the coding agent's reports from now on (the watcher tells them).
			await chord(async (ctx) => {
				await (await ctx.get(Watcher, {})).watch({ work, tmux: session, folder }, ctx);
			}, context);
			return answered({ work, session, folder, branch, repo: top });
		},
	});
}

/** What `dejan__worker__work__show` answers: a work item's fields. */
const ShowAnswer = obj({
	session: described(str(), "The tmux session the coding agent runs in."),
	folder: described(str(), "The worktree folder the tmux session starts in."),
	branch: described(str(), "The branch the worktree has checked out."),
	repo: described(str(), "The git repository the worktree belongs to."),
	issue: described(str(), "The Todos issue id the work is for (empty: none)."),
	status: described(WorkStatus, "Where the work stands: working, review or done."),
});

/** `dejan__worker__work__show`: a work item's fields. */
function showTool() {
	return defineTool({
		name: "show",
		description:
			`Reads a work item's \`session\`, \`folder\`, \`branch\`, \`repo\`, \`issue\` and \`status\` (${WORK_FROM}). ` +
			"Answers those fields.",
		parameters: obj({ work: described(WorkId, `The work item's id: ${WORK_FROM}.`) }),
		structuredOutputSchema: ShowAnswer,
		replay: "safe",
		execute: async ({ work }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const item = await getThingWith(WorkKind, work, "read", ctx);
					return {
						session: item.session.value,
						folder: item.folder.value,
						branch: item.branch.value,
						repo: item.repo.value,
						issue: item.issue.value,
						status: item.status.value,
					};
				}, context),
			),
	});
}

/** `dejan__worker__work__set-status`: moves a work item to another status. */
function setStatusTool() {
	return defineTool({
		name: "set-status",
		description: `Moves a work item to another \`status\` (working, review or done) (${WORK_FROM}). Answers \`{ status }\`.`,
		parameters: obj({ work: described(WorkId, `The work item's id: ${WORK_FROM}.`), status: WorkStatus }),
		structuredOutputSchema: obj({ status: WorkStatus }),
		execute: async ({ work, status }, _api, context) =>
			answered({
				status: await chord(async (ctx) => {
					const set = await (await getThingWith(WorkKind, work, "write", ctx)).setStatus({ status }, ctx);
					// Done: the coding agent's reports are no longer told to this session.
					if (status === "done") await (await ctx.get(Watcher, {})).unwatch({ work }, ctx);
					return set;
				}, context),
			}),
	});
}

/** One commit of a branch: its short hash and subject. */
const Commit = obj({
	sha: described(str(), "The commit's short hash."),
	subject: described(str(), "The commit's subject line."),
});

/** What `dejan__worker__work__evidence` answers: the worktree's git facts and the coding agent's last messages. */
const EvidenceAnswer = obj({
	branch: described(str(), "The branch the worktree has checked out."),
	head: described(Commit, "The worktree's HEAD commit."),
	base: described(
		str(),
		"The merge-base commit with the repository's base branch (origin/main, main, origin/master or master), or empty when none was found.",
	),
	commits: described(arr(Commit), "The branch's commits since base, newest first (at most 50)."),
	status: described(
		arr(str()),
		"The worktree's uncommitted, staged and untracked entries, as `git status --porcelain` lines.",
	),
	diff: described(
		str(),
		"The unified diff from base (or HEAD when base is empty) to the worktree's files, at most `diff_max` characters (default 60000). Untracked files are in `status`, not in `diff`.",
	),
	cut: described(bool(), "Whether the diff was cut at `diff_max`."),
	transcript: described(
		arr(TranscriptMessage),
		"The coding agent's last transcript messages (at most `messages`, default 6), oldest first; empty when it has no pi session yet.",
	),
});

/** `dejan__worker__work__evidence`: the objective record of a work item's worktree and coding agent, for a review. */
function evidenceTool() {
	return defineTool({
		name: "evidence",
		description:
			"Gathers the evidence of a work item for review: the worktree's branch, HEAD, merge-base with the repository's " +
			"base branch, the commits since it, the uncommitted entries (`git status --porcelain`), the diff from base " +
			"(or HEAD) to the worktree's files (at most `diff_max` characters, default 60000), and the coding agent's " +
			`last transcript messages (at most \`messages\`, default 6) (${WORK_FROM}). ` +
			"Answers `{ branch, head, base, commits, status, diff, cut, transcript }`.",
		parameters: obj({
			work: described(WorkId, `The work item's id: ${WORK_FROM}.`),
			diff_max: opt(described(int({ min: 0, max: 120_000 }), "The most diff characters returned (default 60000).")),
			messages: opt(described(int({ min: 1, max: 50 }), "How many transcript messages from the end (default 6).")),
		}),
		structuredOutputSchema: EvidenceAnswer,
		replay: "safe",
		execute: async ({ work, diff_max, messages }, api, context) => {
			const env = envOf(api);
			const item = await chord(async (ctx) => {
				const reading = await getThingWith(WorkKind, work, "read", ctx);
				return { folder: reading.folder.value, branch: reading.branch.value, issue: reading.issue.value };
			}, context);
			const folder = item.folder;
			const dir = ["-C", folder];

			const branchOut = await git(env, [...dir, "rev-parse", "--abbrev-ref", "HEAD"], context);
			if (branchOut.exitCode !== 0) {
				throw invalid("args", `review: ${folder} is no git worktree: ${branchOut.stderr.trim() || "exit"}`);
			}
			const branch = branchOut.stdout.trim();

			const headOut = await git(env, [...dir, "log", "-1", "--format=%H%x00%s"], context);
			const [headSha = "", headSubject = ""] = headOut.stdout.trim().split("\u0000");

			let base = "";
			for (const candidate of ["origin/main", "main", "origin/master", "master"]) {
				const verify = await git(
					env,
					[...dir, "rev-parse", "--verify", "--quiet", `${candidate}^{commit}`],
					context,
				);
				if (verify.exitCode !== 0) continue;
				const mergeBase = await git(env, [...dir, "merge-base", "HEAD", candidate], context);
				if (mergeBase.exitCode === 0 && mergeBase.stdout.trim() !== "") {
					base = mergeBase.stdout.trim();
					break;
				}
			}

			const range = base === "" ? "HEAD" : `${base}..HEAD`;
			const logOut = await git(env, [...dir, "log", "--format=%h%x00%s", "-n", "50", range], context);
			const commits = logOut.stdout
				.split("\n")
				.filter((line) => line.length > 0)
				.map((line) => {
					const [sha = "", subject = ""] = line.split("\u0000");
					return { sha, subject };
				});

			const statusOut = await git(env, [...dir, "status", "--porcelain"], context);
			const status = statusOut.stdout.split("\n").filter((line) => line.length > 0);

			const max = diff_max ?? 60_000;
			const diffOut = await git(env, [...dir, "diff", base === "" ? "HEAD" : base], context);
			const whole = diffOut.stdout;
			const diff = whole.slice(0, max);
			const cut = whole.length > diff.length;

			const transcript = await readTranscript(env, folder, messages ?? 6, context);

			return answered({
				branch,
				head: { sha: headSha, subject: headSubject },
				base,
				commits,
				status,
				diff,
				cut,
				transcript: transcript.ok ? transcript.messages : [],
			});
		},
	});
}

/** What `dejan__worker__work__watch` answers. */
const WatchAnswer = obj({
	tmux: described(str(), "The tmux session watched."),
	folder: described(str(), "The worktree folder watched."),
});

/** `dejan__worker__work__watch`: starts (or restarts) watching a work item's coding agent for this session. */
function watchTool() {
	return defineTool({
		name: "watch",
		description:
			"Starts (or restarts) watching a work item's coding agent for this session: when the coding agent reports " +
			"back (it ends a turn with a message and no tool call), this session's agent receives the report as a " +
			"message. `start` watches already; use this after a work item was made elsewhere or a watch was lost. " +
			`Answers \`{ tmux, folder }\` (${WORK_FROM}).`,
		parameters: obj({ work: described(WorkId, `The work item's id: ${WORK_FROM}.`) }),
		structuredOutputSchema: WatchAnswer,
		execute: async ({ work }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const item = await getThingWith(WorkKind, work, "read", ctx);
					const tmuxName = item.session.value;
					const folder = item.folder.value;
					await (await ctx.get(Watcher, {})).watch({ work, tmux: tmuxName, folder }, ctx);
					return { tmux: tmuxName, folder };
				}, context),
			),
	});
}

/** What `dejan__worker__work__pickup` answers. */
const PickupAnswer = obj({
	board: described(str(), "The picked board's workspace id."),
	repo: described(str(), "The repository its work is for."),
});

/** `dejan__worker__work__pickup`: picks a Todos board for this session: new issues on it are told to it. */
function pickupTool() {
	return defineTool({
		name: "pickup",
		description:
			"Picks a Todos board for your session: when a new issue appears on the board (a `dejan.todos.issue` thing), " +
			"this session's agent receives a message about it and starts the work when the issue is in `todo`. " +
			`\`workspace\` is the board's workspace id (a place, ${WORKSPACE_FROM}); \`repo\` the git repository the ` +
			"board's work is in (left out: your working folder). Answers `{ board, repo }`.",
		parameters: obj({
			workspace: described(WorkspaceId, `The board's workspace id: ${WORKSPACE_FROM}.`),
			repo: opt(
				described(
					str({ min: 1, max: 4096 }),
					"The git repository folder the board's work is in; left out: your working folder.",
				),
			),
		}),
		structuredOutputSchema: PickupAnswer,
		execute: async ({ workspace, repo }, api, context) => {
			const folder = repo ?? envOf(api).cwd;
			await chord(async (ctx) => {
				await (await ctx.get(Picker, {})).pick({ board: workspace, repo: folder }, ctx);
			}, context);
			return answered({ board: workspace, repo: folder });
		},
	});
}

/** What `dejan__worker__work__unpickup` answers. */
const UnpickupAnswer = obj({ board: described(str(), "The board no longer picked.") });

/** `dejan__worker__work__unpickup`: stops picking a Todos board and forgets the issues already told of on it. */
function unpickupTool() {
	return defineTool({
		name: "unpickup",
		description:
			"Stops picking a Todos board for your session and forgets the issues already told of on it " +
			`(\`workspace\`: the board's workspace id, ${WORKSPACE_FROM}). Answers \`{ board }\`.`,
		parameters: obj({ workspace: described(WorkspaceId, `The board's workspace id: ${WORKSPACE_FROM}.`) }),
		structuredOutputSchema: UnpickupAnswer,
		execute: async ({ workspace }, _api, context) => {
			await chord(async (ctx) => {
				await (await ctx.get(Picker, {})).unpick({ board: workspace }, ctx);
			}, context);
			return answered({ board: workspace });
		},
	});
}
