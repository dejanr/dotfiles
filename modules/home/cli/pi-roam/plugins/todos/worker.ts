// The Todos plugin on a session's worker: the issue kind's agent tools, in its code-mode namespace
// `dejan__todos__issue`: make an issue, read one, move it across the board, assign it, set its priority or describe it.
// Each tool opens its issue for the call and checks its tick then (`getThingWith`). The agent finds issues with
// `pi__things__workspace__things`.
import { agentTool, defineFacet, obj, opt, str, Workspace, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import {
	answered,
	defineTool,
	getThingWith,
	MAKER_NOTE,
	makeAsAgents,
	type SessionObjects,
	thingTools,
	WORKSPACE_FROM,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { ASSIGNEE_MAX, DESCRIPTION_MAX, IssueId, IssueKind, Priority, Status } from "./contract.ts";

/** Where an issue's id comes from, as the tools' descriptions say it. */
const ISSUE_FROM = `\`issue\` from ${agentTool(Workspace.name, "things")} or a make's answer`;

export default defineFacet((_host, self) => {
	thingTools(self, IssueKind, {
		description: "Issues on a Todos board: cards with a status column, priority, assignee and description.",
		tools: ({ here }) => [make(here), read(), move(), assign(), setPriority(), setDescription()],
	});
});

/** dejan__todos__issue__make: an issue in the session, or in a place (a board). */
function make(here: SessionObjects["here"]) {
	return defineTool({
		name: "make",
		description:
			`Makes an issue in your session, or in a place (${WORKSPACE_FROM}), on a board there. ` +
			`\`name\` is the issue's title; \`status\` starts in Backlog, \`priority\` at Medium. Answers \`{ issue }\`. ${MAKER_NOTE}`,
		parameters: obj({
			workspace: opt(WorkspaceId),
			name: str({ min: 1, max: 200 }),
			status: opt(Status),
			priority: opt(Priority),
			assignee: opt(str({ max: ASSIGNEE_MAX })),
			description: opt(str({ max: DESCRIPTION_MAX })),
		}),
		structuredOutputSchema: obj({ issue: IssueId }),
		execute: async ({ workspace, name, ...input }, _api, context) =>
			answered({
				issue: await chord((ctx) => makeAsAgents(here, workspace, IssueKind, { name, input }, ctx), context),
			}),
	});
}

/** dejan__todos__issue__read: an issue's fields. */
function read() {
	return defineTool({
		name: "read",
		description: `Reads an issue's \`status\`, \`priority\`, \`assignee\` and \`description\` (${ISSUE_FROM}).`,
		parameters: obj({ issue: IssueId }),
		structuredOutputSchema: obj({ status: Status, priority: Priority, assignee: str(), description: str() }),
		replay: "safe",
		execute: async ({ issue }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const reading = await getThingWith(IssueKind, issue, "read", ctx);
					return {
						status: reading.status.value,
						priority: reading.priority.value,
						assignee: reading.assignee.value,
						description: reading.description.value,
					};
				}, context),
			),
	});
}

/** dejan__todos__issue__move: moves an issue to another column. */
function move() {
	return defineTool({
		name: "move",
		description: `Moves an issue to the \`status\` column given (${ISSUE_FROM}). Answers \`{ status }\`.`,
		parameters: obj({ issue: IssueId, status: Status }),
		structuredOutputSchema: obj({ status: Status }),
		execute: async ({ issue, status }, _api, context) =>
			answered({
				status: await chord(
					async (ctx) => (await getThingWith(IssueKind, issue, "write", ctx)).move({ status }, ctx),
					context,
				),
			}),
	});
}

/** dejan__todos__issue__assign: sets who works on an issue. */
function assign() {
	return defineTool({
		name: "assign",
		description: `Sets who works on an issue (${ISSUE_FROM}); \`""\` clears it. Answers \`{ assignee }\`.`,
		parameters: obj({ issue: IssueId, assignee: str({ max: ASSIGNEE_MAX }) }),
		structuredOutputSchema: obj({ assignee: str() }),
		execute: async ({ issue, assignee }, _api, context) =>
			answered({
				assignee: await chord(
					async (ctx) => (await getThingWith(IssueKind, issue, "write", ctx)).assign({ assignee }, ctx),
					context,
				),
			}),
	});
}

/** dejan__todos__issue__set-priority: sets an issue's priority. */
function setPriority() {
	return defineTool({
		name: "set-priority",
		description: `Sets an issue's priority (${ISSUE_FROM}). Answers \`{ priority }\`.`,
		parameters: obj({ issue: IssueId, priority: Priority }),
		structuredOutputSchema: obj({ priority: Priority }),
		execute: async ({ issue, priority }, _api, context) =>
			answered({
				priority: await chord(
					async (ctx) => (await getThingWith(IssueKind, issue, "write", ctx)).setPriority({ priority }, ctx),
					context,
				),
			}),
	});
}

/** dejan__todos__issue__set-description: replaces an issue's description. */
function setDescription() {
	return defineTool({
		name: "set-description",
		description: `Replaces an issue's description (${ISSUE_FROM}). Answers \`{ description }\`.`,
		parameters: obj({ issue: IssueId, description: str({ max: DESCRIPTION_MAX }) }),
		structuredOutputSchema: obj({ description: str() }),
		execute: async ({ issue, description }, _api, context) =>
			answered({
				description: await chord(
					async (ctx) => (await getThingWith(IssueKind, issue, "write", ctx)).setDescription({ description }, ctx),
					context,
				),
			}),
	});
}
