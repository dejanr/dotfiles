// The board view: a Todos board is a project — its chats (the sessions below it) and its issues as five columns
// (Backlog, Todo, In progress, Review, Done) of the cards living here and from above, each card live with its status,
// priority and assignee, with buttons to move it one column back or forward for whoever holds Write. "New issue" opens
// the add sheet on the issue's make form; "New chat" opens the start composer here, making a session in this board.
import { Button, ButtonLink, Stack, Text } from "@earendil-works/elanor-react";
import type { ThingListRow, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	AddThing,
	ErrorLine,
	type Hold,
	useAction,
	useCommand,
	useHeldEach,
	useLinks,
	useMessages,
	useThings,
	type WorkspaceViewProps,
} from "@earendil-works/pi-roam/v1/web";
import { StartComposer } from "@earendil-works/pi-roam/v1/web/coding";
import { useState } from "react";
import { NewIssue } from "./commands.ts";
import { IssueKind, STATUSES } from "./contract.ts";
import { PRIORITY_LABEL, STATUS_LABEL } from "./labels.ts";
import { messages } from "./messages.ts";
import styles from "./todos.module.css";

/** What the board's view reads: the workspace's children (the chats below it), there in held.data from the first render. */
export const BOARD_READ = ["children"] as const;

/** What a card reads of its issue. */
const CARD_READ = ["status", "priority", "assignee"] as const;

/** The board: its chats, its issues as columns of cards. */
export function BoardScreen({ workspace, held }: WorkspaceViewProps<typeof BOARD_READ>) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const issues = useThings(workspace, { kind: IssueKind });
	const [adding, setAdding] = useState(false);
	const [chatting, setChatting] = useState(false);
	useCommand(NewIssue, adding ? undefined : () => setAdding(true));
	const rows = issues.kind === "ready" ? issues.rows : [];
	const chats = held.data.children.rows.filter((row) => row.kind === SessionWorkspace.name);
	// One hold per issue, live: its status picks its column, its priority and assignee show on its card.
	const holds = useHeldEach(
		IssueKind.contract,
		rows.map((row) => ({ workspace, thing: row.thing })),
		CARD_READ,
	);
	return (
		<Stack gap="medium" data-todos-board="">
			<Stack direction="row" align="center" gap="small" wrap="wrap">
				<Text className={styles.title}>{t("boardTitle")}</Text>
				<Button data-todos-new onClick={() => setAdding(true)}>
					{t("newIssue")}
				</Button>
				<Button hierarchy="secondary" data-todos-new-chat onClick={() => setChatting((open) => !open)}>
					{t("newChat")}
				</Button>
			</Stack>
			{adding && (
				<AddThing
					workspace={workspace}
					start={{ kind: IssueKind.name }}
					opens
					onAdded={() => setAdding(false)}
					onClose={() => setAdding(false)}
				/>
			)}
			{chatting && (
				<div className={styles.composer} data-todos-composer="">
					<StartComposer place={workspace} />
				</div>
			)}
			<div className={styles.chats} data-todos-chats="">
				<Text className={styles.label}>{t("chats")}</Text>
				{chats.length === 0 ? (
					<Text className={styles.empty}>{t("noChats")}</Text>
				) : (
					<Stack direction="row" gap="xSmall" wrap="wrap">
						{chats.map((chat) => (
							<ButtonLink
								key={chat.workspace}
								hierarchy="tertiary"
								data-todos-chat={chat.workspace}
								href={links.href({ kind: "workspace", workspace: chat.workspace })}
							>
								{chat.name}
							</ButtonLink>
						))}
					</Stack>
				)}
			</div>
			{issues.kind === "loading" ? (
				<Text>{t("loading")}</Text>
			) : issues.kind === "unavailable" ? (
				<Text>{issues.why ?? t("empty")}</Text>
			) : issues.kind === "failed" ? (
				<ErrorLine text={issues.error} />
			) : rows.length === 0 ? (
				<Text>{t("empty")}</Text>
			) : (
				<div className={styles.board} data-todos-columns="">
					{STATUSES.map((status) => {
						const cards = rows
							.map((row, index) => ({ row, hold: holds[index] }))
							.filter(({ hold }) => hold.kind === "ready" && hold.held.data.status === status);
						return (
							<section key={status} className={styles.column} data-todos-column={status}>
								<header className={styles.columnHead}>
									<Text>{t(STATUS_LABEL[status])}</Text>
									<span className={styles.count} data-todos-count={status}>
										{cards.length}
									</span>
								</header>
								<div className={styles.cards}>
									{cards.length === 0 ? (
										<Text className={styles.empty}>{t("emptyColumn")}</Text>
									) : (
										cards.map(({ row, hold }) => (
											<IssueCard key={row.thing} workspace={workspace} row={row} hold={hold} />
										))
									)}
								</div>
							</section>
						);
					})}
				</div>
			)}
		</Stack>
	);
}

/** One issue's card in its column: its title as a link, its priority and assignee, and its move buttons with Write. */
function IssueCard({
	workspace,
	row,
	hold,
}: {
	readonly workspace: WorkspaceId;
	readonly row: ThingListRow;
	readonly hold: Hold<typeof IssueKind.contract, typeof CARD_READ>;
}) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const action = useAction(hold.kind === "ready" ? hold.held : undefined);
	if (hold.kind !== "ready") return null;
	const { status, priority, assignee } = hold.held.data;
	const write = hold.held.can.write;
	const at = STATUSES.indexOf(status);
	const back = at > 0 ? STATUSES[at - 1] : undefined;
	const forward = at >= 0 && at < STATUSES.length - 1 ? STATUSES[at + 1] : undefined;
	return (
		<article className={styles.card} data-todos-card={row.thing} data-todos-status={status}>
			<a className={styles.cardTitle} href={links.href({ kind: "thing", workspace, thing: row.thing })}>
				{row.name}
			</a>
			<div className={styles.cardMeta}>
				<span className={styles.priority} data-todos-priority={priority}>
					{t(PRIORITY_LABEL[priority])}
				</span>
				{assignee !== "" && (
					<span className={styles.assignee} data-todos-assignee={assignee}>
						{assignee}
					</span>
				)}
			</div>
			{write !== undefined && (
				<div className={styles.cardMoves}>
					{back !== undefined && (
						<Button
							hierarchy="tertiary"
							data-todos-move={back}
							aria-label={t("moveBack") + ": " + t(STATUS_LABEL[back])}
							pending={action.pending}
							onClick={() => action.run((ctx) => write.move({ status: back }, ctx))}
						>
							{"← " + t(STATUS_LABEL[back])}
						</Button>
					)}
					{forward !== undefined && (
						<Button
							hierarchy="tertiary"
							data-todos-move={forward}
							aria-label={t("moveForward") + ": " + t(STATUS_LABEL[forward])}
							pending={action.pending}
							onClick={() => action.run((ctx) => write.move({ status: forward }, ctx))}
						>
							{t(STATUS_LABEL[forward]) + " →"}
						</Button>
					)}
				</div>
			)}
			<ErrorLine text={action.error} />
		</article>
	);
}
