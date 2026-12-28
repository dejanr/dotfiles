// The issue's make form in a page of a real server: the board's New issue opens the add sheet on it (a drawer on a
// phone, a modal on a desktop), its rows pick the status and priority (a sheet of choices on a phone, a menu on a
// desktop), and Make sends what was set, the assignee and description only when filled; a Make request's prefill starts
// it.
import assert from "node:assert/strict";
import { it } from "node:test";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { DESKTOP, PHONE } from "@earendil-works/pi-roam/v1/testing";
import { type ComponentPage, componentPage } from "@earendil-works/pi-roam/v1/testing/component";
import type { MakeState } from "@earendil-works/pi-roam/v1/web";
import { useWorkspace, type ViewRoute } from "@earendil-works/pi-roam/v1/web";
import { waitFor } from "@testing-library/dom";
import { BOARD_READ, BoardScreen } from "../board.tsx";
import { IssueKind } from "../contract.ts";
import { IssueMake } from "../issue-make.tsx";

const NO_ROUTE: ViewRoute<undefined> = { value: undefined, inner: [], go: () => {}, replace: () => {} };

/** The board of `workspace`, drawn as its host draws it. */
function Board({ workspace }: { readonly workspace: WorkspaceId }) {
	const hold = useWorkspace(workspace, BOARD_READ);
	return hold.kind === "ready" ? <BoardScreen workspace={workspace} held={hold.held} route={NO_ROUTE} /> : null;
}

/** A page at `viewport` where the person may make issues in Team. */
async function opened(viewport: typeof PHONE | typeof DESKTOP): Promise<ComponentPage> {
	return componentPage({ as: "participant", viewport });
}

/** The board, with no chats. */
async function board(page: ComponentPage): Promise<void> {
	page.render(<Board workspace={page.team} />);
	await page.screen.findByRole("button", { name: "New issue" });
}

/** The element `selector` matches, waited for. */
async function shown(selector: string): Promise<HTMLElement> {
	let found: HTMLElement | null = null;
	await waitFor(() => {
		found = document.querySelector<HTMLElement>(selector);
		assert.ok(found !== null, selector);
	});
	return found as unknown as HTMLElement;
}

/** The arguments of every make the page sent. */
function makes(page: ComponentPage): unknown[] {
	return page.calls.log.filter((call) => call.method === "makeThing").map((call) => call.args[0]);
}

/** Opens the board's New issue and waits for the add sheet's make step on the issue's form. */
async function newIssue(page: ComponentPage): Promise<void> {
	await page.user.click(await page.screen.findByRole("button", { name: "New issue" }));
	await shown(`[data-things-make-step="${IssueKind.name}"] [data-todos-make]`);
}

it("makes an issue from the board on a phone, then on a desktop", async () => {
	const page = await opened(PHONE);
	await board(page);
	await newIssue(page);
	// Options start folded: only the description shows until More options opens.
	const description = (await page.screen.findByLabelText("Description")) as HTMLTextAreaElement;
	assert.equal(document.querySelector("[data-todos-make-status]"), null);
	const more = await page.screen.findByRole("button", { name: "More options" });
	assert.equal(more.getAttribute("aria-expanded"), "false");
	await page.user.click(more);
	// A phone: the sheet is the drawer, the form's rows the phone's taller ones.
	await shown('[data-sheet-frame="drawer"]');
	assert.equal((await shown('[data-todos-make-status="backlog"]')).dataset.narrow, "");
	assert.equal((await shown('[data-todos-make-priority="medium"]')).dataset.narrow, "");
	// Each pick row opens a sheet of the choices, the chosen one current.
	await page.user.click(await shown("[data-todos-make-status]"));
	assert.equal((await shown('[data-pick-sheet] [data-pick-option="backlog"]')).getAttribute("aria-current"), "true");
	await page.user.click(await shown('[data-pick-sheet] [data-pick-option="todo"]'));
	await shown('[data-todos-make-status="todo"]');
	await page.user.click(await shown("[data-todos-make-priority]"));
	await page.user.click(await shown('[data-pick-sheet] [data-pick-option="high"]'));
	await shown('[data-todos-make-priority="high"]');
	await page.user.type(await page.screen.findByLabelText("Assignee"), "  Ann ");
	await page.user.type(description, "Fit the form");
	await page.user.keyboard("{Enter}");
	await page.user.type(description, "to a phone");
	// The title is proposed from the description's first line until the person renames it.
	await page.screen.findByRole("heading", { name: "Fit the form" });
	await page.user.click(await shown("[data-things-make-go]"));
	await waitFor(() =>
		assert.deepEqual(makes(page), [
			{
				kind: IssueKind.name,
				name: "Fit the form",
				input: { status: "todo", priority: "high", assignee: "Ann", description: "Fit the form\nto a phone" },
			},
		]),
	);
	// `opens`: the made issue opens, and the sheet ends.
	await waitFor(() =>
		assert.ok(
			page.moves.some((move) => move.to.includes("/t/")),
			"the made issue opened",
		),
	);
	await waitFor(() => assert.equal(document.querySelector("[data-todos-make]"), null));

	// A desktop: the sheet is the modal, the rows open a menu of the choices (folded again until More options).
	await page.setViewport(DESKTOP);
	await newIssue(page);
	await shown('[data-sheet-frame="modal"]');
	// The made issue cleared its draft: the form starts blank again.
	await waitFor(() =>
		assert.equal(document.querySelector<HTMLTextAreaElement>("[data-todos-make-description]")?.value, ""),
	);
	assert.equal(document.querySelector("[data-todos-make-status]"), null);
	await page.user.click(await page.screen.findByRole("button", { name: "More options" }));
	assert.equal((await shown('[data-todos-make-status="backlog"]')).dataset.narrow, undefined);
	await page.user.click(await shown("[data-todos-make-status]"));
	await page.user.click(await page.screen.findByRole("menuitemradio", { name: "In progress" }));
	await shown('[data-todos-make-status="in-progress"]');
	await page.user.click(await shown("[data-todos-make-priority]"));
	await page.user.click(await page.screen.findByRole("menuitemradio", { name: "Urgent" }));
	await shown('[data-todos-make-priority="urgent"]');
	// Blank text is no assignee and no description.
	await page.user.type(await page.screen.findByLabelText("Assignee"), "   ");
	await page.user.type(await page.screen.findByLabelText("Description"), "  ");
	await page.user.click(await shown("[data-things-make-go]"));
	await waitFor(() =>
		assert.deepEqual(makes(page).at(1), {
			kind: IssueKind.name,
			name: "Issue",
			input: { status: "in-progress", priority: "urgent" },
		}),
	);
	assert.deepEqual(page.errors, []);
});

it("starts from a Make request's prefill and stays usable at every breakpoint", async () => {
	const page = await opened(DESKTOP);
	const states: MakeState<unknown>[] = [];
	page.render(
		<IssueMake
			workspace={page.team}
			blocked={false}
			prefill={{ status: "review", priority: "low", assignee: "Bo" }}
			onState={(state) => {
				states.push(state);
			}}
		/>,
	);
	await shown('[data-todos-make-status="review"]');
	// The prefill's non-default options keep the options open.
	assert.equal(
		(await page.screen.findByRole("button", { name: "More options" })).getAttribute("aria-expanded"),
		"true",
	);
	await waitFor(() =>
		assert.deepEqual(states.at(-1), {
			kind: "ready",
			input: { status: "review", priority: "low", assignee: "Bo" },
		}),
	);
	const assignee = (await page.screen.findByLabelText("Assignee")) as HTMLInputElement;
	const description = (await page.screen.findByLabelText("Description")) as HTMLTextAreaElement;
	assert.equal(assignee.getAttribute("placeholder"), "Optional");
	assert.equal(description.getAttribute("placeholder"), "What needs doing? (optional)");
	await page.user.type(description, "Review the copy");
	await waitFor(() =>
		assert.deepEqual(states.at(-1), {
			kind: "ready",
			name: "Review the copy",
			input: { status: "review", priority: "low", assignee: "Bo", description: "Review the copy" },
		}),
	);
	// 48rem: the phone rows below it, the desktop rows from it; the last step crosses back with the form as it was.
	const breakpoints: readonly [number, number, boolean, boolean][] = [
		[320, 568, true, true],
		[375, 667, true, true],
		[390, 844, true, true],
		[768, 1024, true, false],
		[1024, 768, false, false],
		[1280, 900, false, false],
		[1440, 900, false, false],
		[390, 844, true, true],
	];
	for (const [width, height, phone, narrow] of breakpoints) {
		await page.setViewport({ width, height, phone });
		const where = `${width}x${height}`;
		await waitFor(() =>
			assert.equal(
				document.querySelector("[data-todos-make-status]")?.hasAttribute("data-narrow"),
				narrow,
				`rows at ${where}`,
			),
		);
		for (const row of ["status", "priority", "assignee"]) {
			// The assignee's hook is on its input, inside the row div that turns; a pick row's hook is on the row itself.
			await waitFor(() => {
				const marked = document.querySelector(`[data-todos-make-${row}]`);
				assert.ok(marked !== null, `${row} at ${where}`);
				assert.equal(
					(marked.closest("li > div") ?? marked).hasAttribute("data-narrow"),
					narrow,
					`${row} at ${where}`,
				);
			});
		}
		// The controls are there, holding what was entered; the optional hints stay.
		const status = (await shown('[data-todos-make-status="review"]')).textContent ?? "";
		assert.ok(status.includes("Status") && status.includes("Review"), `status at ${where}`);
		const priority = (await shown('[data-todos-make-priority="low"]')).textContent ?? "";
		assert.ok(
			priority.includes("Priority") && priority.includes("Low"),
			`priority ${JSON.stringify(priority)} at ${where}`,
		);
		const who = (await page.screen.findByLabelText("Assignee")) as HTMLInputElement;
		assert.equal(who.value, "Bo", where);
		assert.equal(who.getAttribute("placeholder"), "Optional", where);
		const what = (await page.screen.findByLabelText("Description")) as HTMLTextAreaElement;
		assert.equal(what.value, "Review the copy", where);
		assert.equal(what.getAttribute("placeholder"), "What needs doing? (optional)", where);
		assert.deepEqual(
			states.at(-1),
			{
				kind: "ready",
				name: "Review the copy",
				input: { status: "review", priority: "low", assignee: "Bo", description: "Review the copy" },
			},
			where,
		);
	}
	await page.user.clear(await page.screen.findByLabelText("Assignee"));
	await waitFor(() =>
		assert.deepEqual(states.at(-1), {
			kind: "ready",
			name: "Review the copy",
			input: { status: "review", priority: "low", description: "Review the copy" },
		}),
	);
	assert.deepEqual(page.errors, []);
});

it("folds the options away by default and keeps what was chosen", async () => {
	const page = await opened(DESKTOP);
	const states: MakeState<unknown>[] = [];
	page.render(
		<IssueMake
			workspace={page.team}
			blocked={false}
			onState={(state) => {
				states.push(state);
			}}
		/>,
	);
	// Collapsed: only the description shows, and the form is ready with the defaults.
	const description = (await page.screen.findByLabelText("Description")) as HTMLTextAreaElement;
	assert.equal(document.querySelector("[data-todos-make-status]"), null);
	assert.equal(document.querySelector("[data-todos-make-priority]"), null);
	assert.equal(document.querySelector("[data-todos-make-assignee]"), null);
	const more = await page.screen.findByRole("button", { name: "More options" });
	assert.equal(more.getAttribute("aria-expanded"), "false");
	await waitFor(() =>
		assert.deepEqual(states.at(-1), { kind: "ready", input: { status: "backlog", priority: "medium" } }),
	);
	await page.user.type(description, "Just the description");
	// Open: the rows show, and a pick changes what is sent.
	await page.user.click(more);
	await shown('[data-todos-make-status="backlog"]');
	assert.equal(more.getAttribute("aria-expanded"), "true");
	await page.user.click(await shown("[data-todos-make-status]"));
	await page.user.click(await page.screen.findByRole("menuitemradio", { name: "Todo" }));
	await shown('[data-todos-make-status="todo"]');
	await page.user.type(await page.screen.findByLabelText("Assignee"), "Ann");
	await waitFor(() =>
		assert.deepEqual(states.at(-1), {
			kind: "ready",
			name: "Just the description",
			input: { status: "todo", priority: "medium", assignee: "Ann", description: "Just the description" },
		}),
	);
	// Fold it again: the rows go, the choices stay.
	await page.user.click(more);
	await waitFor(() => assert.equal(document.querySelector("[data-todos-make-status]"), null));
	assert.equal(more.getAttribute("aria-expanded"), "false");
	assert.deepEqual(states.at(-1), {
		kind: "ready",
		name: "Just the description",
		input: { status: "todo", priority: "medium", assignee: "Ann", description: "Just the description" },
	});
	// Opening it again shows them.
	await page.user.click(more);
	await shown('[data-todos-make-status="todo"]');
	assert.equal(((await page.screen.findByLabelText("Assignee")) as HTMLInputElement).value, "Ann");
	assert.deepEqual(page.errors, []);
});

it("keeps a draft across closing the sheet and 48rem, and clears it on make", async () => {
	const page = await opened(PHONE);
	await board(page);
	// The New issue command (C) opens the sheet on the issue's make form.
	await page.user.keyboard("c");
	await shown(`[data-things-make-step="${IssueKind.name}"] [data-todos-make]`);
	const description = (await page.screen.findByLabelText("Description")) as HTMLTextAreaElement;
	await page.user.type(description, "Fix login");
	await page.user.keyboard("{Enter}");
	await page.user.type(description, "Second line");
	await page.screen.findByRole("heading", { name: "Fix login" });
	await page.user.click(await page.screen.findByRole("button", { name: "More options" }));
	await page.user.click(await shown("[data-todos-make-status]"));
	await page.user.click(await shown('[data-pick-sheet] [data-pick-option="todo"]'));
	await shown('[data-todos-make-status="todo"]');
	await page.user.type(await page.screen.findByLabelText("Assignee"), "Ann");
	// Closing the sheet keeps the draft; reopening finds the fields, the open options and the proposed title.
	await page.user.click(await shown("[data-sheet-close]"));
	await waitFor(() => assert.equal(document.querySelector("[data-todos-make]"), null));
	await newIssue(page);
	assert.equal(
		((await page.screen.findByLabelText("Description")) as HTMLTextAreaElement).value,
		"Fix login\nSecond line",
	);
	assert.equal(((await page.screen.findByLabelText("Assignee")) as HTMLInputElement).value, "Ann");
	await shown('[data-todos-make-status="todo"]');
	assert.equal(
		(await page.screen.findByRole("button", { name: "More options" })).getAttribute("aria-expanded"),
		"true",
	);
	await page.screen.findByRole("heading", { name: "Fix login" });
	// Crossing 48rem while the sheet is open remounts the built-in frame; the draft keeps the fields.
	await page.setViewport(DESKTOP);
	await shown('[data-sheet-frame="modal"]');
	await waitFor(() =>
		assert.equal((page.screen.getByLabelText("Description") as HTMLTextAreaElement).value, "Fix login\nSecond line"),
	);
	assert.equal(((await page.screen.findByLabelText("Assignee")) as HTMLInputElement).value, "Ann");
	await shown('[data-todos-make-status="todo"]');
	await page.screen.findByRole("heading", { name: "Fix login" });
	// Make sends the draft and clears it: the next New issue starts blank again.
	await page.user.click(await shown("[data-things-make-go]"));
	await waitFor(() => assert.equal(makes(page).length, 1));
	await waitFor(() => assert.equal(document.querySelector("[data-todos-make]"), null));
	await page.setViewport(PHONE);
	await newIssue(page);
	assert.equal(((await page.screen.findByLabelText("Description")) as HTMLTextAreaElement).value, "");
	assert.equal(document.querySelector("[data-todos-make-status]"), null);
	assert.equal(
		(await page.screen.findByRole("button", { name: "More options" })).getAttribute("aria-expanded"),
		"false",
	);
	assert.deepEqual(makes(page), [
		{
			kind: IssueKind.name,
			name: "Fix login",
			input: { status: "todo", priority: "medium", assignee: "Ann", description: "Fix login\nSecond line" },
		},
	]);
	assert.deepEqual(page.errors, []);
});
