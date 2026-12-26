// A board's unfinished issue make form: its fields and whether More options was open, kept in a stored page slot per
// board workspace. Closing the sheet, a reload, or crossing 48rem while the sheet is open finds the draft again; a make
// clears it. A stored slot is per person and device, given up last when storage is full (the person's own words).

import { bool, nullable, obj, type Static, str } from "@earendil-works/pi-roam/v1";
import { ASSIGNEE_MAX, DESCRIPTION_MAX, Priority, Status } from "./contract.ts";
import { todosPage } from "./web-plugin.ts";

/** What the make form holds: its fields and whether More options is open. */
const IssueDraft = obj({
	status: Status,
	priority: Priority,
	assignee: str({ max: ASSIGNEE_MAX }),
	description: str({ max: DESCRIPTION_MAX }),
	more: bool(),
});

/** A board's unfinished issue make form (see the file's head). */
export type IssueDraft = Static<typeof IssueDraft>;

/** Each board's unfinished make form, by the board's workspace id (`null`: none). */
export const IssueDraftSlot = todosPage.pageSlot<IssueDraft | null>("issue-draft", {
	initial: null,
	stored: { version: 1, schema: nullable(IssueDraft), evict: "last" },
});
