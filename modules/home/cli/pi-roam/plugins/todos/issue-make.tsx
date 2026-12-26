// The issue kind's make form: the description the new issue starts with, then its status, priority and assignee
// behind "More options" (the issue starts in Backlog at Medium priority, unassigned); the add sheet draws the title
// (the issue's name), which the form proposes from the description's first line until the person edits it. As rows
// under the make step's frame, the issue's Settings face before it exists: status and priority pick rows (a menu on a
// desktop, a sheet of full-width choices on a phone), the assignee typed in its row, above a description field across
// the sheet growing with its text. One column, desktop and phone alike; options a Make request suggested start open.
// The form's fields are a stored page slot per board, so closing the sheet, a reload or crossing 48rem finds them
// again; a make clears them.
import { Button, Collapsible, Field, TextArea } from "@earendil-works/elanor-react";
import { NAME_MAX } from "@earendil-works/pi-roam/v1";
import {
	ExpandLessIcon,
	ExpandMoreIcon,
	InputRow,
	type MakeProps,
	PickRow,
	RowList,
	useMakeState,
	useMessages,
	usePageSlot,
} from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";
import { DESCRIPTION_MAX, PRIORITIES, type Priority, STATUSES, type Status } from "./contract.ts";
import { type IssueDraft, IssueDraftSlot } from "./draft.ts";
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

/** The form's fields before the person changes them: the prefill wins over a stored draft, field by field. */
function fieldsOf(prefill: Partial<IssueInput> | undefined, draft: IssueDraft | null): IssueDraft {
	return {
		status: prefill?.status ?? draft?.status ?? "backlog",
		priority: prefill?.priority ?? draft?.priority ?? "medium",
		assignee: prefill?.assignee ?? draft?.assignee ?? "",
		description: prefill?.description ?? draft?.description ?? "",
		more:
			(prefill?.status !== undefined && prefill.status !== "backlog") ||
			(prefill?.priority !== undefined && prefill.priority !== "medium") ||
			(prefill?.assignee ?? "").trim() !== "" ||
			(draft?.more ?? false),
	};
}

/** Whether the fields hold nothing worth keeping as a draft. */
function blank(fields: IssueDraft): boolean {
	return (
		fields.status === "backlog" &&
		fields.priority === "medium" &&
		fields.assignee === "" &&
		fields.description === "" &&
		!fields.more
	);
}

/** The issue's proposed title from the description: its first non-blank line, cut to a name's length. */
function titleOf(description: string): string | undefined {
	const line = description
		.split(/\r?\n/)
		.find((one) => one.trim() !== "")
		?.trim();
	return line === undefined ? undefined : line.slice(0, NAME_MAX);
}

/** The make form: ready at once, starting in Backlog at Medium priority; inert while the frame makes it. */
export function IssueMake({ workspace, onState, prefill, blocked }: MakeProps<IssueInput>) {
	const { t } = useMessages(messages);
	// The prefill starts the form; a later one is not taken (as the fields initialized once before).
	const [given] = useState(prefill);
	const [stored, setStored] = usePageSlot(IssueDraftSlot, workspace);
	const [fields, setFields] = useState<IssueDraft>(() => fieldsOf(given, stored));
	// A stored draft read from browser storage arrives after the first paint; it fills the form until the person edits.
	const [edited, setEdited] = useState(false);
	useEffect(() => {
		if (!edited && stored !== null) setFields(fieldsOf(given, stored));
	}, [stored, edited, given]);
	// A make out or done clears the draft; a sheet closed without one keeps it.
	useEffect(() => {
		if (blocked) setStored(null);
	}, [blocked, setStored]);
	const change = (next: IssueDraft) => {
		setFields(next);
		setEdited(true);
		setStored(blank(next) ? null : next);
	};
	const update = (patch: Partial<IssueDraft>) => change({ ...fields, ...patch });
	useMakeState(onState, () => {
		const input: IssueInput = { status: fields.status, priority: fields.priority };
		if (fields.assignee.trim() !== "") input.assignee = fields.assignee.trim();
		if (fields.description.trim() !== "") input.description = fields.description;
		const name = titleOf(fields.description);
		return name === undefined ? { kind: "ready", input } : { kind: "ready", input, name };
	}, [fields]);
	return (
		<div className={styles.make} data-todos-make={blocked ? "blocked" : ""} inert={blocked}>
			<Field.Root className={styles.describe}>
				<Field.Label className={styles.describeLabel}>{t("description")}</Field.Label>
				<TextArea
					className={styles.describeText}
					data-todos-make-description=""
					maxLength={DESCRIPTION_MAX}
					onValueChange={(next: string) => update({ description: next })}
					placeholder={t("makeDescriptionPlaceholder")}
					rows={5}
					value={fields.description}
				/>
			</Field.Root>
			<Collapsible.Root className={styles.more} open={fields.more} onOpenChange={(open) => update({ more: open })}>
				<Collapsible.Trigger
					className={styles.moreTrigger}
					data-todos-make-more=""
					render={<Button hierarchy="tertiary" iconEnd={fields.more ? <ExpandLessIcon /> : <ExpandMoreIcon />} />}
				>
					{t("moreOptions")}
				</Collapsible.Trigger>
				<Collapsible.Panel>
					<RowList>
						<PickRow
							data={{ "data-todos-make-status": fields.status }}
							label={t("status")}
							onPick={(status) => update({ status })}
							options={STATUSES.map((one) => ({ value: one, label: t(STATUS_LABEL[one]) }))}
							value={fields.status}
						/>
						<PickRow
							data={{ "data-todos-make-priority": fields.priority }}
							label={t("priority")}
							onPick={(priority) => update({ priority })}
							options={PRIORITIES.map((one) => ({ value: one, label: t(PRIORITY_LABEL[one]) }))}
							value={fields.priority}
						/>
						<InputRow
							data={{ "data-todos-make-assignee": "" }}
							label={t("assignee")}
							onChange={(assignee) => update({ assignee })}
							placeholder={t("makeAssigneePlaceholder")}
							value={fields.assignee}
						/>
					</RowList>
				</Collapsible.Panel>
			</Collapsible.Root>
		</div>
	);
}
