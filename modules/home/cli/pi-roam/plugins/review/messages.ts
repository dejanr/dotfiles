// The plugin's texts people see: the review tools kind's title in Settings with one row per tool, and the titles,
// labels and enumerations of the work, review and lesson kinds.

import { reviewPlugin } from "./plugin.ts";

/** The review plugin's texts, by key. */
export const messages = reviewPlugin.messages({
	en: {
		kindTitle: "Review tools",
		// Its tools kind's Settings (`switchesPage`): the note, what hiding it means, a row per switch.
		toolsNote:
			"Agents can find coding agents running in tmux: list their sessions, read a window, type into it and read their transcripts.",
		toolsHidden: "Disabled here: agents here and below get no review tools.",
		toolSessions: "List tmux sessions and windows",
		toolRead: "Read a tmux window's screen",
		toolSend: "Type into a tmux window",
		toolTranscript: "Read a coding agent's transcript",
		// The work kind (`dejan.review.work`): its titles, its ticks and its statuses.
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
		// The review kind (`dejan.review.review`).
		reviewTitle: "Review",
		reviewView: "Review",
		reviewVerdict: "Verdict",
		reviewFindings: "Findings",
		verdictApprove: "Approved",
		verdictChanges: "Changes requested",
		verdictDecide: "Needs a decision",
		tickReview: "Review",
		// The lesson kind (`dejan.review.lesson`).
		lessonTitle: "Lesson",
		lessonView: "Lesson",
		lessonRule: "Rule",
		lessonWhy: "Why",
		lessonScope: "Scope",
		lessonTopic: "Topic",
		lessonSource: "Source",
		topicPractice: "Best practice",
		topicDecision: "Decision",
		topicArchitecture: "Architecture",
		tickLesson: "Record a lesson",
	},
});
