// The board's texts for each status and priority: its columns, its cards' buttons and its pickers.

import type { Priority, Status } from "./contract.ts";

/** The message key of each status column's title. */
export const STATUS_LABEL = {
	backlog: "statusBacklog",
	todo: "statusTodo",
	"in-progress": "statusInProgress",
	review: "statusReview",
	done: "statusDone",
} as const satisfies Record<Status, string>;

/** The message key of each priority's title. */
export const PRIORITY_LABEL = {
	low: "priorityLow",
	medium: "priorityMedium",
	high: "priorityHigh",
	urgent: "priorityUrgent",
} as const satisfies Record<Priority, string>;
