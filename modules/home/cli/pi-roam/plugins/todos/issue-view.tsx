// An issue's view: its status column and priority as pickers, its assignee and description as fields saved with
// Write; a reader without Write sees them read only.
import { Button, Input, Stack, Text, TextArea } from "@earendil-works/elanor-react";
import { ErrorLine, type ThingViewProps, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";
import { type IssueKind, PRIORITIES, STATUSES } from "./contract.ts";
import { PRIORITY_LABEL, STATUS_LABEL } from "./labels.ts";
import { messages } from "./messages.ts";
import styles from "./todos.module.css";

/** What the issue's view reads: its registration's read set, there in held.data from the first render. */
export const ISSUE_READ = ["status", "priority", "assignee", "description"] as const;

/** An issue: its fields for a reader, its controls for one who may work on it. */
export function IssueScreen({ held }: ThingViewProps<typeof IssueKind, typeof ISSUE_READ>) {
	const { status, priority, assignee, description } = held.data;
	const write = held.can.write; // undefined without Write
	const action = useAction(held);
	const { t } = useMessages(messages);
	// The fields' drafts: what the person typed, reset when the stored value changes (an agent's edit, a save).
	const [who, setWho] = useState(assignee);
	const [what, setWhat] = useState(description);
	useEffect(() => setWho(assignee), [assignee]);
	useEffect(() => setWhat(description), [description]);
	return (
		<Stack gap="medium" data-todos-issue="">
			<div className={styles.field}>
				<Text className={styles.label}>{t("status")}</Text>
				<div className={styles.picker}>
					{STATUSES.map((one) => (
						<Button
							key={one}
							hierarchy={one === status ? "primary" : "tertiary"}
							data-todos-status={one}
							aria-pressed={one === status}
							disabled={write === undefined}
							pending={action.pending}
							onClick={() => write !== undefined && action.run((ctx) => write.move({ status: one }, ctx))}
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
							data-todos-priority={one}
							aria-pressed={one === priority}
							disabled={write === undefined}
							pending={action.pending}
							onClick={() =>
								write !== undefined && action.run((ctx) => write.setPriority({ priority: one }, ctx))
							}
						>
							{t(PRIORITY_LABEL[one])}
						</Button>
					))}
				</div>
			</div>
			<div className={styles.field}>
				<Text className={styles.label}>{t("assignee")}</Text>
				<div className={styles.inline}>
					<Input
						aria-label={t("assignee")}
						disabled={write === undefined}
						placeholder={t("assigneePlaceholder")}
						value={who}
						onValueChange={(next: string) => setWho(next)}
					/>
					{write !== undefined && (
						<Button
							data-todos-save-assignee
							aria-label={t("saveAssignee")}
							pending={action.pending}
							disabled={who === assignee}
							onClick={() => action.run((ctx) => write.assign({ assignee: who }, ctx))}
						>
							{t("save")}
						</Button>
					)}
				</div>
			</div>
			<div className={styles.field}>
				<Text className={styles.label}>{t("description")}</Text>
				<TextArea
					aria-label={t("description")}
					disabled={write === undefined}
					placeholder={t("descriptionPlaceholder")}
					value={what}
					onValueChange={(next: string) => setWhat(next)}
				/>
				{write !== undefined && (
					<Button
						data-todos-save-description
						aria-label={t("saveDescription")}
						pending={action.pending}
						disabled={what === description}
						onClick={() => action.run((ctx) => write.setDescription({ description: what }, ctx))}
					>
						{t("save")}
					</Button>
				)}
			</div>
			{write === undefined && <Text>{t("readOnly")}</Text>}
			<ErrorLine text={action.error} />
		</Stack>
	);
}
