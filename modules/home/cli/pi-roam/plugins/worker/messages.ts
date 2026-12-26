// The plugin's texts people see: the worker tools kind's title in Settings with one row per tool, and the work kind's
// titles, labels and statuses.

import { workerPlugin } from "./plugin.ts";

/** The worker plugin's texts, by key. */
export const messages = workerPlugin.messages({
	en: {
		kindTitle: "Worker tools",
		// Its tools kind's Settings (`switchesPage`): the note, what hiding it means, a row per switch.
		toolsNote:
			"Agents can find coding agents running in tmux: list their sessions, read a window, type into it and read their transcripts.",
		toolsHidden: "Disabled here: agents here and below get no worker tools.",
		toolSessions: "List tmux sessions and windows",
		toolRead: "Read a tmux window's screen",
		toolSend: "Type into a tmux window",
		toolTranscript: "Read a coding agent's transcript",
		// The work kind (`dejan.worker.work`): its titles, its ticks and its statuses.
		workTitle: "Work",
		workView: "Work",
		workStatus: "Status",
		workSession: "Session",
		workFolder: "Folder",
		workBranch: "Branch",
		workRepo: "Repository",
		workIssue: "Issue",
		statusWorking: "Working",
		statusReview: "In review",
		statusDone: "Done",
		tickRead: "Read",
		tickWrite: "Work",
	},
});
