// The issue kind's make form: the description the new issue starts with, then its status, priority and assignee
// behind "More options" (the issue starts in Backlog at Medium priority, unassigned); the add sheet draws the title
// (the issue's name). As rows under the make step's frame, the issue's Settings face before it exists: status and
// priority pick rows (a menu on a desktop, a sheet of full-width choices on a phone), the assignee typed in its row,
// above a description field across the sheet growing with its text. One column, desktop and phone alike; options a
// Make request suggested start open.
import { Button, Collapsible, Field, TextArea } from "@earendil-works/elanor-react";
import {
	ExpandLessIcon,
	ExpandMoreIcon,
	InputRow,
	type MakeProps,
	PickRow,
	RowList,
	useMakeState,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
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
	// Suggestions beyond the defaults stay visible: the options open with them.
	const [more, setMore] = useState(
		(prefill?.status !== undefined && prefill.status !== "backlog") ||
			(prefill?.priority !== undefined && prefill.priority !== "medium") ||
			(prefill?.assignee ?? "").trim() !== "",
	);
	useMakeState(onState, () => {
		const input: IssueInput = { status, priority };
		if (assignee.trim() !== "") input.assignee = assignee.trim();
		if (description.trim() !== "") input.description = description;
		return { kind: "ready", input };
	}, [status, priority, assignee, description]);
	return (
		<div className={styles.make} data-todos-make={blocked ? "blocked" : ""} inert={blocked}>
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
			<Collapsible.Root className={styles.more} open={more} onOpenChange={setMore}>
				<Collapsible.Trigger
					className={styles.moreTrigger}
					data-todos-make-more=""
					render={<Button hierarchy="tertiary" iconEnd={more ? <ExpandLessIcon /> : <ExpandMoreIcon />} />}
				>
					{t("moreOptions")}
				</Collapsible.Trigger>
				<Collapsible.Panel>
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
				</Collapsible.Panel>
			</Collapsible.Root>
		</div>
	);
}
