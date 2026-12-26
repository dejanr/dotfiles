// The issue kind's make form: the status, priority, assignee and description the new issue starts with; the add sheet
// draws the title (the issue's name).
import { Button, Input, Stack, Text, TextArea } from "@earendil-works/elanor-react";
import { type MakeProps, useMakeState, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import { PRIORITIES, type Priority, STATUSES, type Status } from "./contract.ts";
import { PRIORITY_LABEL, STATUS_LABEL } from "./labels.ts";
import { messages } from "./messages.ts";
import styles from "./todos.module.css";

/** What the make form sends: every field but the name, the optional ones only when filled. */
type IssueInput = {
	status?: Status;
	priority?: Priority;
	assignee?: string;
	description?: string;
};

/** The make form: ready at once, starting in Backlog at Medium priority. */
export function IssueMake({ onState, prefill }: MakeProps<IssueInput>) {
	const { t } = useMessages(messages);
	const [status, setStatus] = useState<Status>(prefill?.status ?? "backlog");
	const [priority, setPriority] = useState<Priority>(prefill?.priority ?? "medium");
	const [assignee, setAssignee] = useState(prefill?.assignee ?? "");
	const [description, setDescription] = useState(prefill?.description ?? "");
	useMakeState(onState, () => {
		const input: IssueInput = { status, priority };
		if (assignee.trim() !== "") input.assignee = assignee.trim();
		if (description.trim() !== "") input.description = description;
		return { kind: "ready", input };
	}, [status, priority, assignee, description]);
	return (
		<Stack gap="medium" data-todos-make="">
			<div className={styles.field}>
				<Text className={styles.label}>{t("status")}</Text>
				<div className={styles.picker}>
					{STATUSES.map((one) => (
						<Button
							key={one}
							hierarchy={one === status ? "primary" : "tertiary"}
							aria-pressed={one === status}
							onClick={() => setStatus(one)}
						>
							{t(STATUS_LABEL[one])}
						</Button>
					))}
				</div>
			</div>
			<div className={styles.field}>
				<Text className={styles.label}>{t("priority")}</Text>
				<div className={styles.picker}>
					{PRIORITIES.map((one) => (
						<Button
							key={one}
							hierarchy={one === priority ? "primary" : "tertiary"}
							aria-pressed={one === priority}
							onClick={() => setPriority(one)}
						>
							{t(PRIORITY_LABEL[one])}
						</Button>
					))}
				</div>
			</div>
			<div className={styles.field}>
				<Text className={styles.label}>{t("makeAssignee")}</Text>
				<Input
					aria-label={t("makeAssignee")}
					value={assignee}
					onValueChange={(next: string) => setAssignee(next)}
				/>
			</div>
			<div className={styles.field}>
				<Text className={styles.label}>{t("makeDescription")}</Text>
				<TextArea
					aria-label={t("makeDescription")}
					value={description}
					onValueChange={(next: string) => setDescription(next)}
				/>
			</div>
		</Stack>
	);
}
