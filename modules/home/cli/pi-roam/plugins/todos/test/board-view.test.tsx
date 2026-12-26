// The board on page stand-ins: five columns of the issues in the workspace, each card live, moved to the next column
// with its button.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { ids } from "@earendil-works/pi-roam/v1/testing";
import { type PageStandIns, pageStandIns, standIn, standInValue } from "@earendil-works/pi-roam/v1/testing/page";
import { waitFor } from "@testing-library/dom";
import { BoardScreen } from "../board.tsx";
import { IssueKind, type Priority, type Status } from "../contract.ts";
import todosWeb from "../web.tsx";

const pi = ids.workspace("pi");
const issue = ids.thing("i1", IssueKind);
const chat = ids.session("chat1");

let page: PageStandIns;
let status: ReturnType<typeof standInValue<Status>>;
beforeEach(async () => {
	status = standInValue<Status>("backlog");
	const priority = standInValue<Priority>("medium");
	const assignee = standInValue<string>("");
	const description = standInValue<string>("");
	page = await pageStandIns(
		{
			tree: {
				workspace: pi,
				kind: ids.kind("pi.things.pi"),
				name: "Pi",
				things: [{ thing: issue, kind: IssueKind.name, name: "Ship the board", ticks: ["read", "write"] }],
			},
			serve: [
				standIn(IssueKind, ({ self }) => ({
					status: () => status.watch(self),
					priority: () => priority.watch(self),
					assignee: () => assignee.watch(self),
					description: () => description.watch(self),
					move: async ({ status: next }: { status: Status }) => {
						status.set(next);
						return next;
					},
					assign: async ({ assignee: next }: { assignee: string }) => {
						assignee.set(next);
						return next;
					},
					setPriority: async ({ priority: next }: { priority: Priority }) => {
						priority.set(next);
						return next;
					},
					setDescription: async ({ description: next }: { description: string }) => {
						description.set(next);
						return next;
					},
				})),
			],
			builtIns: ["things", "transcript", "mentions", "preferences", "coding"],
			facets: [{ name: "dejan.todos", facet: todosWeb }],
		},
		context,
	);
	const held = {
		data: {
			children: {
				rows: [
					{
						workspace: chat,
						kind: SessionWorkspace.name,
						name: "Fix login",
						leaf: true,
						presence: { kind: "inert" },
					},
				],
			},
		},
		can: {},
		plain: {},
	};
	page.render(<BoardScreen workspace={pi} held={held as never} route={undefined as never} />);
});
afterEach(() => page.close(context));

it("draws the columns and moves a card to the next column", async () => {
	await page.screen.findByText("Ship the board");
	await page.screen.findByText("Fix login");
	assert.ok(document.querySelector(`[data-todos-chat="${chat}"]`) !== null, "the chat link");
	for (const column of ["backlog", "todo", "in-progress", "review", "done"]) {
		assert.ok(document.querySelector(`[data-todos-column="${column}"]`) !== null, column);
	}
	assert.equal(document.querySelector('[data-todos-count="backlog"]')?.textContent, "1");
	await page.user.click(await page.screen.findByRole("button", { name: "Move forward: Todo" }));
	await waitFor(() => assert.equal(status.value, "todo"));
	await waitFor(() => assert.equal(document.querySelector('[data-todos-count="todo"]')?.textContent, "1"));
	assert.equal(document.querySelector('[data-todos-count="backlog"]')?.textContent, "0");
	assert.deepEqual(page.errors, []);
});
