// The review plugin on the page: its tools kind's Settings face (`switchesPage`: one row per tool), the work, review
// and lesson kinds' pages and views (their fields) and its texts.

import { Stack, Text } from "@earendil-works/elanor-react";
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { CheckRow, DescriptionIcon, type ThingViewProps, thingPage, useMessages } from "@earendil-works/pi-roam/v1/web";
import { switchesPage } from "@earendil-works/pi-roam/v1/web/harness";
import {
	LessonKind,
	LessonView,
	REVIEW_SWITCHES,
	ReviewKind,
	ReviewToolsKind,
	ReviewView,
	WorkKind,
	WorkView,
} from "./contract.ts";
import { messages } from "./messages.ts";

/** The message key of each work status's label. */
const STATUS_LABELS = {
	working: "statusWorking",
	review: "statusReview",
	done: "statusDone",
} as const;

/** The message key of each verdict's label. */
const VERDICT_LABELS = {
	approve: "verdictApprove",
	changes: "verdictChanges",
	decide: "verdictDecide",
} as const;

/** The message key of each lesson topic's label. */
const TOPIC_LABELS = {
	practice: "topicPractice",
	decision: "topicDecision",
	architecture: "topicArchitecture",
} as const;

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	switchesPage(self, ReviewToolsKind, {
		makeRow: CheckRow,
		title: messages.message("kindTitle"),
		icon: DescriptionIcon,
		switches: REVIEW_SWITCHES,
		note: messages.message("toolsNote"),
		hiddenLine: messages.message("toolsHidden"),
		labels: {
			sessions: { label: messages.message("toolSessions") },
			read: { label: messages.message("toolRead") },
			send: { label: messages.message("toolSend") },
			transcript: { label: messages.message("toolTranscript") },
		},
	});
	thingPage(self, WorkKind, {
		title: messages.message("workTitle"),
		icon: DescriptionIcon,
		views: [
			{
				id: WorkView,
				title: messages.message("workView"),
				area: "main",
				component: WorkScreen,
				read: ["session", "folder", "branch", "repo", "issue", "status"],
			},
		],
	});
	thingPage(self, ReviewKind, {
		title: messages.message("reviewTitle"),
		icon: DescriptionIcon,
		views: [
			{
				id: ReviewView,
				title: messages.message("reviewView"),
				area: "main",
				component: ReviewScreen,
				read: ["work", "verdict", "findings"],
			},
		],
	});
	thingPage(self, LessonKind, {
		title: messages.message("lessonTitle"),
		icon: DescriptionIcon,
		views: [
			{
				id: LessonView,
				title: messages.message("lessonView"),
				area: "main",
				component: LessonScreen,
				read: ["rule", "why", "scope", "topic", "source"],
			},
		],
	});
});

/** A work item: its status and where the coding agent works. */
function WorkScreen({
	held,
}: ThingViewProps<typeof WorkKind, ["session", "folder", "branch", "repo", "issue", "status"]>) {
	const { session, folder, branch, repo, issue, status } = held.data;
	const { t } = useMessages(messages);
	return (
		<Stack gap="small" data-review-work="">
			<Text data-review-work-status={status}>
				{t("workStatus")}: {t(STATUS_LABELS[status])}
			</Text>
			<Text>
				{t("workSession")}: {session}
			</Text>
			<Text>
				{t("workBranch")}: {branch}
			</Text>
			<Text>
				{t("workFolder")}: {folder}
			</Text>
			<Text>
				{t("workRepo")}: {repo}
			</Text>
			{issue !== "" && (
				<Text>
					{t("workIssue")}: {issue}
				</Text>
			)}
		</Stack>
	);
}

/** A review: its verdict, the work item it reviews and its findings. */
function ReviewScreen({ held }: ThingViewProps<typeof ReviewKind, ["work", "verdict", "findings"]>) {
	const { work, verdict, findings } = held.data;
	const { t } = useMessages(messages);
	return (
		<Stack gap="small" data-review-review="">
			<Text data-review-verdict={verdict}>
				{t("reviewVerdict")}: {t(VERDICT_LABELS[verdict])}
			</Text>
			<Text>{work}</Text>
			<Text data-review-findings="">{findings}</Text>
		</Stack>
	);
}

/** A lesson: its rule, why, scope, topic and source. */
function LessonScreen({ held }: ThingViewProps<typeof LessonKind, ["rule", "why", "scope", "topic", "source"]>) {
	const { rule, why, scope, topic, source } = held.data;
	const { t } = useMessages(messages);
	return (
		<Stack gap="small" data-review-lesson="">
			<Text data-review-topic={topic}>
				{t("lessonTopic")}: {t(TOPIC_LABELS[topic])}
			</Text>
			<Text>
				{t("lessonRule")}: {rule}
			</Text>
			{why !== "" && (
				<Text>
					{t("lessonWhy")}: {why}
				</Text>
			)}
			{scope !== "" && (
				<Text>
					{t("lessonScope")}: {scope}
				</Text>
			)}
			{source !== "" && (
				<Text>
					{t("lessonSource")}: {source}
				</Text>
			)}
		</Stack>
	);
}
