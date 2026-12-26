// The Todos plugin in the coding app's rail: a Todos group listing the reader's boards (the root level's places of the
// board kind, drawn through RailRowView so a press opens the board with the rail beside it and its menu is the row's),
// and the look of a board row wherever the rail shows one (the group, the Places tree, search): the board icon.
import { SideNavigation } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { ErrorLine, LayersIcon, NotAvailable, useMessages } from "@earendil-works/pi-roam/v1/web";
import {
	type CodingRailRow,
	type CodingRailSection,
	type RailModel,
	RailRowView,
} from "@earendil-works/pi-roam/v1/web/coding";
import { useId } from "react";
import { Board } from "./contract.ts";
import { messages } from "./messages.ts";
import { todosPlugin } from "./plugin.ts";

/** The boards right below the rail's root, each a rail row opened as the board's own view. */
function BoardsSection({ root, model }: { readonly root: WorkspaceId; readonly model: RailModel }) {
	const { t } = useMessages(messages);
	const label = useId();
	const level = model.source.useLevel(root, model.rootPath);
	switch (level.kind) {
		case "loading":
			return null;
		case "unavailable":
			return level.why === undefined ? <NotAvailable /> : <span>{level.why}</span>;
		case "failed":
			return <ErrorLine text={level.error} />;
		case "ready": {
			const boards = model
				.level(level.value)
				.places.filter((row) => row.kind === "workspace" && row.workspaceKind === Board.name);
			if (boards.length === 0) return null;
			return (
				<SideNavigation.Root aria-labelledby={label} data-todos-rail={root}>
					<SideNavigation.Group aria-labelledby={label} role="group">
						<SideNavigation.GroupLabel id={label}>{t("boardTitle")}</SideNavigation.GroupLabel>
						<SideNavigation.List>
							{boards.map((row) => (
								<SideNavigation.Item key={row.workspace}>
									<RailRowView model={model} row={row} />
								</SideNavigation.Item>
							))}
						</SideNavigation.List>
					</SideNavigation.Group>
				</SideNavigation.Root>
			);
		}
	}
}

/** The Todos group in the coding rail: after Pinned (10) and before Places (50). */
export const TODOS_SECTION: CodingRailSection = {
	slot: "body",
	part: todosPlugin.id("boards"),
	order: 20,
	component: BoardsSection,
};

/** A board's row in the rail: its icon; the board's kind title names it elsewhere. */
export const TODOS_ROWS: CodingRailRow = { kind: Board.name, icon: () => <LayersIcon /> };
