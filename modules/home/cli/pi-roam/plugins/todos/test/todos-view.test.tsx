// An issue's view on page stand-ins: its pickers move it and set its priority, its fields save with Write, Read alone
// shows them read only.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { ids } from "@earendil-works/pi-roam/v1/testing";
import { type PageStandIns, pageStandIns, standIn, standInValue } from "@earendil-works/pi-roam/v1/testing/page";
import { PageView, usePageView } from "@earendil-works/pi-roam/v1/web";
import { waitFor } from "@testing-library/dom";
import { IssueKind, IssueView, type Priority, type Status } from "../contract.ts";
import todosWeb from "../web.tsx";

const pi = ids.workspace("pi");
const issue = ids.thing("i1", IssueKind);

/** The page: what its address shows, drawn by the page host (as the chrome's frame draws it). */
function Page() {
	return <PageView current page={usePageView()} />;
}

let page: PageStandIns;
/** The issue's stored fields, as the test sets them and the stand-in server keeps them. */
let status: ReturnType<typeof standInValue<Status>>;
let priority: ReturnType<typeof standInValue<Priority>>;
let assignee: ReturnType<typeof standInValue<string>>;
let description: ReturnType<typeof standInValue<string>>;
beforeEach(async () => {
	status = standInValue<Status>("backlog");
	priority = standInValue<Priority>("medium");
	assignee = standInValue<string>("");
	description = standInValue<string>("");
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
			address: `/w/${pi}/t/${issue}?view=${IssueView}`,
		},
		context,
	);
	page.render(<Page />);
});
afterEach(() => page.close(context));

it("moves an issue with Write, and shows it read only with Read alone", async () => {
	await page.user.click(await page.screen.findByRole("button", { name: "In progress" }));
	await waitFor(() => assert.equal(status.value, "in-progress"));
	// Read alone: no Save buttons, the pickers disabled.
	page.behavior.setTicks(issue, ["read"]);
	await waitFor(() => assert.ok(page.screen.queryByRole("button", { name: "Save assignee" }) === null));
	assert.deepEqual(page.errors, []);
});

it("sets its priority with Write", async () => {
	await page.user.click(await page.screen.findByRole("button", { name: "Urgent" }));
	await waitFor(() => assert.equal(priority.value, "urgent"));
});

it("assigns an issue and describes it with Write", async () => {
	const who = await page.screen.findByLabelText("Assignee");
	await page.user.type(who, "Ann");
	await page.user.click(await page.screen.findByRole("button", { name: "Save assignee" }));
	await waitFor(() => assert.equal(assignee.value, "Ann"));
	const what = await page.screen.findByLabelText("Description");
	await page.user.type(what, "Ship it");
	await page.user.click(await page.screen.findByRole("button", { name: "Save description" }));
	await waitFor(() => assert.equal(description.value, "Ship it"));
});
