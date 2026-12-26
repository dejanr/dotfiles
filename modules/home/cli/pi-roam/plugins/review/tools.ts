// The agents' review tools (`dejan__review__tools__sessions`, `__read`, `__send`, `__transcript`), behind code mode in
// the namespace `dejan__review__tools`: tmux on the machine the calling conversation works on, where the coding agents
// sit, and their pi sessions' transcripts on disk. Every call runs as the conversation's environment (`api.env`), so it
// is the machine and folder the conversation works on, never another.

import { arr, bool, described, int, invalid, obj, opt, str } from "@earendil-works/pi-roam/v1";
import { answered, defineTool } from "@earendil-works/pi-roam/v1/worker/harness";
import { TranscriptMessage, transcriptMust } from "./pi-session.ts";
import { capturePane, envOf, sendText, targetOf, tmux, tmuxMust } from "./tmux.ts";
import { READ_TOOL, SEND_TOOL, SESSIONS_TOOL, TRANSCRIPT_TOOL } from "./tool-names.ts";

/** The namespace's one line in every request's `codemode` section. */
export const REVIEW_DESCRIPTION =
	"Coding agents running in tmux: list their sessions and windows, read a window, type into it, read their pi transcripts.";

/** What every review tool needs, on demand (`api("dejan__review__tools")`). */
export const REVIEW_INSTRUCTIONS =
	"Sessions and windows come from `" +
	SESSIONS_TOOL +
	"`. A window left out is the one named `pi`, else the session's active window. `" +
	TRANSCRIPT_TOOL +
	"` reads the pi coding agent's own session file under ~/.pi/agent/sessions for the window's folder.";

/** The review tools. */
export function reviewTools() {
	return [sessionsTool(), readTool(), sendTool(), transcriptTool()];
}

/** One window of a tmux session, as `list-panes -a` reports it. */
const SessionRow = obj({
	session: described(str(), "The tmux session's name."),
	window: described(int(), "The window's index in its session."),
	name: described(str(), "The window's name (the editor's is `editor`, the coding agent's `pi`)."),
	command: described(str(), "The program running in the window's active pane."),
	cwd: described(str(), "The folder the window's active pane is in."),
});

/** What `dejan__review__tools__sessions` answers. */
const SessionsAnswer = obj({ sessions: arr(SessionRow) });

/** `dejan__review__tools__sessions`: every tmux window on the machine, one row each. */
function sessionsTool() {
	return defineTool({
		name: SESSIONS_TOOL,
		description:
			"Lists the tmux sessions on the machine the conversation works on: one row per window with its session, " +
			"window index and name, running program and folder. Empty when no tmux server runs. Answers `{ sessions }`.",
		parameters: obj({}),
		structuredOutputSchema: SessionsAnswer,
		replay: "safe",
		execute: async (_args, api, context) => {
			const env = envOf(api);
			const format = "#{session_name}|#{window_index}|#{window_name}|#{pane_current_command}|#{pane_current_path}";
			const out = await tmux(env, ["list-panes", "-a", "-F", format], context);
			if (out.exitCode !== 0) {
				if (/no server running|no sessions/i.test(out.stderr)) return answered({ sessions: [] });
				throw invalid("args", `tmux list-panes: ${out.stderr.trim() || `exit ${out.exitCode}`}`);
			}
			const sessions = out.stdout
				.split("\n")
				.filter((line) => line.length > 0)
				.map((line) => {
					const [session = "", window = "0", name = "", command = "", cwd = ""] = line.split("|");
					return { session, window: Number.parseInt(window, 10), name, command, cwd };
				});
			return answered({ sessions });
		},
	});
}

/** What `dejan__review__tools__read` answers. */
const ReadAnswer = obj({
	target: described(str(), "The window read, as `session:window`."),
	text: described(
		str(),
		"The window's plain text: the screen and the history above it, trailing blank lines dropped.",
	),
});

/** `dejan__review__tools__read`: what a tmux window shows. */
function readTool() {
	return defineTool({
		name: READ_TOOL,
		description:
			"Captures what a tmux window shows as plain text, the screen and up to `lines` of history above it (default " +
			"120): what you would see after attaching. Answers `{ target, text }`.",
		parameters: obj({
			session: described(
				str({ min: 1, max: 200 }),
				`The tmux session's name, from ${SESSIONS_TOOL} (a row's \`session\`).`,
			),
			window: opt(
				described(
					str({ min: 1, max: 200 }),
					"The window's name or index; left out: the window named `pi`, else the session's active window.",
				),
			),
			lines: opt(described(int({ min: 0, max: 2_000 }), "Lines of history above the screen (default 120).")),
		}),
		structuredOutputSchema: ReadAnswer,
		replay: "safe",
		execute: async ({ session, window, lines }, api, context) => {
			const env = envOf(api);
			const target = await targetOf(env, session, window, context);
			const text = await capturePane(env, target, lines ?? 120, context);
			return answered({ target, text });
		},
	});
}

/** What `dejan__review__tools__send` answers. */
const SendAnswer = obj({
	target: described(str(), "The window written to, as `session:window`."),
	chars: described(int(), "How many characters of `text` were typed."),
	submitted: described(bool(), "Whether Enter was pressed after the text."),
});

/** `dejan__review__tools__send`: text typed into a tmux window, as a paste. */
function sendTool() {
	return defineTool({
		name: SEND_TOOL,
		description:
			"Types `text` into a tmux window as a paste (bracketed paste, so multi-line text stays in the program's " +
			"editor: the pi coding agent takes it as one input), then presses Enter unless `enter: false`. Answers " +
			"`{ target, chars, submitted }`.",
		parameters: obj({
			session: described(
				str({ min: 1, max: 200 }),
				`The tmux session's name, from ${SESSIONS_TOOL} (a row's \`session\`).`,
			),
			window: opt(
				described(
					str({ min: 1, max: 200 }),
					"The window's name or index; left out: the window named `pi`, else the session's active window.",
				),
			),
			text: described(str({ min: 1, max: 100_000 }), "The text to type: e.g. a prompt for the coding agent."),
			enter: opt(described(bool(), "Press Enter after the text to submit it (default true).")),
		}),
		structuredOutputSchema: SendAnswer,
		execute: async ({ session, window, text, enter }, api, context) => {
			const env = envOf(api);
			const target = await targetOf(env, session, window, context);
			const submitted = enter !== false;
			await sendText(env, target, text, submitted, context);
			return answered({ target, chars: text.length, submitted });
		},
	});
}

/** What `dejan__review__tools__transcript` answers. */
const TranscriptAnswer = obj({
	file: described(str(), "The pi session file read."),
	messages: described(arr(TranscriptMessage), "The last messages, oldest first."),
});

/** `dejan__review__tools__transcript`: the pi coding agent's own messages for a window's folder. */
function transcriptTool() {
	return defineTool({
		name: TRANSCRIPT_TOOL,
		description:
			"Reads the pi coding agent's own session transcript for the folder a tmux window is in: the last `limit` " +
			"messages (default 6) with each one's text and the tools it called, from its session file under " +
			"~/.pi/agent/sessions. Readings: what the agent said and did, exact, not only its screen. Answers " +
			"`{ file, messages }`, oldest first.",
		parameters: obj({
			session: described(
				str({ min: 1, max: 200 }),
				`The tmux session's name, from ${SESSIONS_TOOL} (a row's \`session\`).`,
			),
			window: opt(
				described(
					str({ min: 1, max: 200 }),
					"The window's name or index; left out: the window named `pi`, else the session's active window.",
				),
			),
			limit: opt(described(int({ min: 1, max: 50 }), "How many messages from the end (default 6).")),
		}),
		structuredOutputSchema: TranscriptAnswer,
		replay: "safe",
		execute: async ({ session, window, limit }, api, context) => {
			const env = envOf(api);
			const target = await targetOf(env, session, window, context);
			const path = (
				await tmuxMust(
					env,
					`display-message ${target}`,
					["display-message", "-p", "-t", target, "#{pane_current_path}"],
					context,
				)
			).trim();
			// A worktree removed under the session reads `<path> (deleted)`: the session file is still under the real path.
			const folder = path.replace(/ \(deleted\)$/, "");
			return answered(await transcriptMust(env, folder, limit ?? 6, context));
		},
	});
}
