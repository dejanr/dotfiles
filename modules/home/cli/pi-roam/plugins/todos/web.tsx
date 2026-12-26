// The Todos plugin on the page: the issue kind's title, icon, view and make form; the board workspace kind's title,
// icon and board view; the Todos group in the coding app's rail (the reader's boards as rail rows, opening the board
// with the rail beside it); its texts.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { LayersIcon, TaskAltIcon, thingPage, workspacePage } from "@earendil-works/pi-roam/v1/web";
import { CodingRailRows, CodingRailSections } from "@earendil-works/pi-roam/v1/web/coding";
import { BOARD_READ, BoardScreen } from "./board.tsx";
import { TODOS_ROWS, TODOS_SECTION } from "./coding.tsx";
import { todosCommands } from "./commands.ts";
import { Board, BoardView, IssueKind, IssueView } from "./contract.ts";
import { IssueMake } from "./issue-make.tsx";
import { ISSUE_READ, IssueScreen } from "./issue-view.tsx";
import { messages } from "./messages.ts";

export default defineFacet((_host, self) => {
	todosCommands(self);
	thingPage(self, IssueKind, {
		title: messages.message("kindTitle"),
		icon: TaskAltIcon,
		make: { component: IssueMake },
		views: [
			{
				id: IssueView,
				title: messages.message("issueView"),
				area: "main",
				component: IssueScreen,
				read: ISSUE_READ,
			},
		],
	});
	workspacePage(self, Board, {
		title: messages.message("boardTitle"),
		icon: LayersIcon,
		views: [
			{
				id: BoardView,
				title: messages.message("boardView"),
				area: "main",
				component: BoardScreen,
				read: BOARD_READ,
			},
		],
	});
	self.contribute(CodingRailSections, [TODOS_SECTION]);
	self.contribute(CodingRailRows, [TODOS_ROWS]);
	self.contribute(Translations, messages.translations);
});
