// The board in a page of a real server: five columns of the issues in the workspace, each card live, moved to the next
// column with its button.
import assert from "node:assert/strict";
import { it } from "node:test";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { ids } from "@earendil-works/pi-roam/v1/testing";
import { componentPage } from "@earendil-works/pi-roam/v1/testing/component";
import { useWorkspace, type ViewRoute } from "@earendil-works/pi-roam/v1/web";
import { waitFor } from "@testing-library/dom";
import { BOARD_READ, BoardScreen } from "../board.tsx";
import { IssueKind } from "../contract.ts";

const NO_ROUTE: ViewRoute<undefined> = { value: undefined, inner: [], go: () => {}, replace: () => {} };
const BY = { kind: "plugin", plugin: ids.plugin("pi.testing") } as const;

/** The board of `workspace`, drawn as its host draws it. */
function Board({ workspace }: { readonly workspace: WorkspaceId }) {
	const hold = useWorkspace(workspace, BOARD_READ);
	return hold.kind === "ready" ? <BoardScreen workspace={workspace} held={hold.held} route={NO_ROUTE} /> : null;
}

it("draws the columns and moves a card to the next column", async () => {
	const page = await componentPage({ as: "editor" });
	const { team } = page;
	await page.make(IssueKind, { name: "Ship the board" });
	const chat = await page.things.makeWorkspace({
		kind: SessionWorkspace.name,
		workspace: team,
		name: "Fix login",
		input: { location: null },
		by: BY,
	});
	page.render(<Board workspace={team} />);
	await page.screen.findByText("Ship the board");
	await page.screen.findByText("Fix login");
	assert.ok(document.querySelector(`[data-todos-chat="${chat}"]`) !== null, "the chat link");
	for (const column of ["backlog", "todo", "in-progress", "review", "done"]) {
		assert.ok(document.querySelector(`[data-todos-column="${column}"]`) !== null, column);
	}
	assert.equal(document.querySelector('[data-todos-count="backlog"]')?.textContent, "1");
	await page.user.click(await page.screen.findByRole("button", { name: "Move forward: Todo" }));
	await waitFor(() => assert.equal(document.querySelector('[data-todos-count="todo"]')?.textContent, "1"));
	assert.equal(document.querySelector('[data-todos-count="backlog"]')?.textContent, "0");
	assert.deepEqual(page.errors, []);
});
