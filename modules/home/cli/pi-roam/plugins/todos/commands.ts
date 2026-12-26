// The Todos plugin's commands on the page: New issue opens the board's add sheet on the issue make form (C, or the
// command menu) while a board is shown.

import type { FacetSelf } from "@earendil-works/pi-roam/v1";
import { AddIcon, type Command, command } from "@earendil-works/pi-roam/v1/web";
import { messages } from "./messages.ts";
import { todosPlugin } from "./plugin.ts";

/** Opens a board's New issue sheet: the issue's make form. */
export const NewIssue: Command = {
	id: todosPlugin.id("new-issue"),
	title: messages.message("newIssue"),
	icon: AddIcon,
	keys: ["c"],
};

/** Registers the Todos commands on the page. */
export function todosCommands(self: FacetSelf): void {
	command(self, NewIssue);
}
