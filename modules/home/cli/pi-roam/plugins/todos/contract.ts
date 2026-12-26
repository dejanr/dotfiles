// The Todos plugin's contract: an issue kind (a kanban card with status, priority, assignee and description), a board
// workspace kind that holds issues and draws them as columns, and the ids and schemas both facets share. Data only:
// every facet imports it.
import {
	editor,
	type IdOf,
	method,
	obj,
	oneOf,
	opt,
	participant,
	type Static,
	str,
	viewer,
} from "@earendil-works/pi-roam/v1";
import { messages } from "./messages.ts";
import { todosPlugin } from "./plugin.ts";

/** An issue's column on the board, in board order. */
export const STATUSES = ["backlog", "todo", "in-progress", "review", "done"] as const;
/** One status (see `STATUSES`). */
export const Status = oneOf(...STATUSES);
/** One status (see `STATUSES`). */
export type Status = Static<typeof Status>;

/** An issue's priority. */
export const PRIORITIES = ["low", "medium", "high", "urgent"] as const;
/** One priority (see `PRIORITIES`). */
export const Priority = oneOf(...PRIORITIES);
/** One priority (see `PRIORITIES`). */
export type Priority = Static<typeof Priority>;

/** The longest assignee text: a person's name, an agent's name or a free note. */
export const ASSIGNEE_MAX = 200;
/** The longest description, in characters. */
export const DESCRIPTION_MAX = 4_000;

/** An issue's one view (`dejan.todos.issue`). */
export const IssueView = todosPlugin.view("issue");
/** A board's one view (`dejan.todos.board`). */
export const BoardView = todosPlugin.view("board");

/** An issue: a card people and agents move across a board, assign and describe. */
export const IssueKind = todosPlugin.thing("issue", {
	version: 1,
	make: { atLeast: participant },
	state: {
		status: Status,
		priority: Priority,
		assignee: str(),
		description: str(),
	},
	methods: {
		/** Moves the issue to another column; answers the column it is in. */
		move: method(obj({ status: Status }), Status),
		/** Sets who works on it (`""`: nobody); answers the assignee set. */
		assign: method(obj({ assignee: str({ max: ASSIGNEE_MAX }) }), str()),
		/** Sets its priority; answers the priority set. */
		setPriority: method(obj({ priority: Priority }), Priority),
		/** Replaces its description; answers the description set. */
		setDescription: method(obj({ description: str({ max: DESCRIPTION_MAX }) }), str()),
	},
	ticks: {
		read: {
			label: messages.message("tickRead"),
			gives: ["status", "priority", "assignee", "description"],
			atLeast: viewer,
		},
		write: {
			label: messages.message("tickWrite"),
			gives: ["read", "move", "assign", "setPriority", "setDescription"],
			atLeast: participant,
		},
		edit: { label: messages.message("tickEdit"), for: "people", gives: ["read"], atLeast: editor },
	},
	input: obj({
		status: opt(Status),
		priority: opt(Priority),
		assignee: opt(str({ max: ASSIGNEE_MAX })),
		description: opt(str({ max: DESCRIPTION_MAX })),
	}),
});

/** An issue's id. */
export type IssueId = IdOf<typeof IssueKind>;
/** An issue's id, as a schema. */
export const IssueId = str<IssueId>();

/** A board: a workspace whose view shows its issues as columns (Backlog, Todo, In progress, Review, Done). */
export const Board = todosPlugin.workspace("board", {
	leaf: false,
	make: { atLeast: participant },
	input: obj({}),
	showsThings: true,
});
