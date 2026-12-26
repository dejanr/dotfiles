// The plugin's texts people see: the titles, labels and enumerations of the review and lesson kinds.

import { reviewPlugin } from "./plugin.ts";

/** The review plugin's texts, by key. */
export const messages = reviewPlugin.messages({
	en: {
		// The review kind (`dejan.review.review`).
		reviewTitle: "Review",
		reviewView: "Review",
		reviewVerdict: "Verdict",
		reviewFindings: "Findings",
		verdictApprove: "Approved",
		verdictChanges: "Changes requested",
		verdictDecide: "Needs a decision",
		tickRead: "Read",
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
