// The issue kind's make form: the status, priority, assignee and description the new issue starts with; the add sheet
// draws the title (the issue's name). As rows under the make step's frame, the issue's Settings face before it exists:
// status and priority pick rows (a menu on a desktop, a sheet of full-width choices on a phone), the assignee typed in
// its row, then the description, a field across the sheet growing with its text. One column, desktop and phone alike.
import { Field, TextArea } from "@earendil-works/elanor-react";
import { InputRow, type MakeProps, PickRow, RowList, useMakeState, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import { DESCRIPTION_MAX, PRIORITIES, type Priority, STATUSES, type Status } from "./contract.ts";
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

/** The make form: ready at once, starting in Backlog at Medium priority; inert while the frame makes it. */
export function IssueMake({ onState, prefill, blocked }: MakeProps<IssueInput>) {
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
		<div className={styles.make} data-todos-make={blocked ? "blocked" : ""} inert={blocked}>
			<RowList>
				<PickRow
					data={{ "data-todos-make-status": status }}
					label={t("status")}
					onPick={setStatus}
					options={STATUSES.map((one) => ({ value: one, label: t(STATUS_LABEL[one]) }))}
					value={status}
				/>
				<PickRow
					data={{ "data-todos-make-priority": priority }}
					label={t("priority")}
					onPick={setPriority}
					options={PRIORITIES.map((one) => ({ value: one, label: t(PRIORITY_LABEL[one]) }))}
					value={priority}
				/>
				<InputRow
					data={{ "data-todos-make-assignee": "" }}
					label={t("assignee")}
					onChange={setAssignee}
					placeholder={t("makeAssigneePlaceholder")}
					value={assignee}
				/>
			</RowList>
			<Field.Root className={styles.describe}>
				<Field.Label className={styles.describeLabel}>{t("description")}</Field.Label>
				<TextArea
					className={styles.describeText}
					data-todos-make-description=""
					maxLength={DESCRIPTION_MAX}
					onValueChange={(next: string) => setDescription(next)}
					placeholder={t("makeDescriptionPlaceholder")}
					rows={5}
					value={description}
				/>
			</Field.Root>
		</div>
	);
}
