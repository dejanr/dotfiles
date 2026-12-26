// The worker plugin on the page: its tools kind's Settings face (`switchesPage`: one row per tool), the work kind's page
// and view (its status and where the coding agent works) and its texts.

import { Stack, Text } from "@earendil-works/elanor-react";
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { CheckRow, DescriptionIcon, type ThingViewProps, thingPage, useMessages } from "@earendil-works/pi-roam/v1/web";
import { switchesPage } from "@earendil-works/pi-roam/v1/web/harness";
import { WORKER_SWITCHES, WorkerToolsKind, WorkKind, WorkView } from "./contract.ts";
import { messages } from "./messages.ts";

/** The message key of each work status's label. */
const STATUS_LABELS = {
	working: "statusWorking",
	review: "statusReview",
	done: "statusDone",
} as const;

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	switchesPage(self, WorkerToolsKind, {
		makeRow: CheckRow,
		title: messages.message("kindTitle"),
		icon: DescriptionIcon,
		switches: WORKER_SWITCHES,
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
});

/** A work item: its status and where the coding agent works. */
function WorkScreen({
	held,
}: ThingViewProps<typeof WorkKind, ["session", "folder", "branch", "repo", "issue", "status"]>) {
	const { session, folder, branch, repo, issue, status } = held.data;
	const { t } = useMessages(messages);
	return (
		<Stack gap="small" data-worker-work="">
			<Text data-worker-work-status={status}>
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
