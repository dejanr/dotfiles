// An issue's view in a page of a real server: its pickers move it and set its priority, its fields save with Write, Read
// alone shows them read only.
import assert from "node:assert/strict";
import { it } from "node:test";
import { componentPage } from "@earendil-works/pi-roam/v1/testing/component";
import { waitFor } from "@testing-library/dom";
import { IssueKind, IssueView } from "../contract.ts";

it("moves an issue with Write, and shows it read only with Read alone", async () => {
	const page = await componentPage({ as: "participant" });
	const issue = await page.make(IssueKind, { name: "Ship the board" });
	page.show(issue, IssueView);
	await page.user.click(await page.screen.findByRole("button", { name: "In progress" }));
	await waitFor(() =>
		assert.equal(document.querySelector('[data-todos-status="in-progress"]')?.getAttribute("aria-pressed"), "true"),
	);
	// Read alone: no Save buttons, the pickers disabled.
	await page.setRole("viewer");
	await waitFor(() => assert.ok(page.screen.queryByRole("button", { name: "Save assignee" }) === null));
	assert.equal(
		(await page.screen.findByRole("button", { name: "In progress" })).hasAttribute("disabled"),
		true,
		"the status picker is disabled",
	);
	assert.deepEqual(page.errors, []);
});

it("sets its priority with Write", async () => {
	const page = await componentPage({ as: "participant" });
	page.show(await page.make(IssueKind), IssueView);
	await page.user.click(await page.screen.findByRole("button", { name: "Urgent" }));
	await waitFor(() =>
		assert.equal(document.querySelector('[data-todos-priority="urgent"]')?.getAttribute("aria-pressed"), "true"),
	);
});

it("assigns an issue and describes it with Write", async () => {
	const page = await componentPage({ as: "participant" });
	page.show(await page.make(IssueKind), IssueView);
	const who = await page.screen.findByLabelText("Assignee");
	await page.user.type(who, "Ann");
	await page.user.click(await page.screen.findByRole("button", { name: "Save assignee" }));
	await waitFor(() =>
		assert.equal(document.querySelector('button[aria-label="Save assignee"]')?.hasAttribute("disabled"), true),
	);
	assert.equal((who as HTMLInputElement).value, "Ann");
	const what = await page.screen.findByLabelText("Description");
	await page.user.type(what, "Ship it");
	await page.user.click(await page.screen.findByRole("button", { name: "Save description" }));
	await waitFor(() =>
		assert.equal(document.querySelector('button[aria-label="Save description"]')?.hasAttribute("disabled"), true),
	);
	assert.equal((what as HTMLTextAreaElement).value, "Ship it");
});
