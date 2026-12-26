// The agents' review tools (`dejan__review__review__record`, `__show`), behind code mode in the namespace
// `dejan__review__review`: a review item kind, one recorded review of a work item with its verdict and findings. The
// review itself is written by the reviewing agent: `evidence` (`work.ts`) and `transcript` (`tools.ts`) give the facts,
// the repository's documents, skills and the lesson things the rules, and `send` (`tools.ts`) asks the coding agent
// for fixes. The review is recorded through the things layer as the session's agents (`makeAsAgents`, `getThingWith`).

import { agentTool, described, obj, opt, str, Workspace, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import {
	answered,
	defineTool,
	getThingWith,
	MAKER_NOTE,
	makeAsAgents,
	type SessionObjects,
	WORKSPACE_FROM,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { WorkId } from "../worker/contract.ts";
import { FINDINGS_MAX, ReviewId, ReviewKind, Verdict } from "./contract.ts";

/** The namespace's one line in every request's `codemode` section. */
export const REVIEWS_DESCRIPTION =
	"Reviews: one recorded review of a work item, its verdict (approve, changes or decide) and its findings.";

/** What every review tool needs, on demand (`api("dejan__review__review")`). */
export const REVIEWS_INSTRUCTIONS =
	`\`review\` comes from record's answer or ${agentTool(Workspace.name, "things")}. ` +
	`\`work\` is a work item's id (${agentTool("dejan.worker.work", "start")}'s answer` +
	" or `pi__things__workspace__things`). Record a review when a review is finished: findings in Markdown, what was" +
	" checked, what holds, what must change and what needs a person's decision.";

/** Where a review's id comes from, as the tools' descriptions say it. */
const REVIEW_FROM = `\`review\` from record's answer or ${agentTool(Workspace.name, "things")}`;

/** The review tools of a session's agents. */
export function reviewTools(here: SessionObjects["here"]) {
	return [recordTool(here), showTool()];
}

/** `dejan__review__review__record`: records a review of a work item. */
function recordTool(here: SessionObjects["here"]) {
	return defineTool({
		name: "record",
		description:
			"Records a review of the work item `work`: its `verdict` (`approve`, `changes` or `decide`) and its " +
			"`findings` in Markdown (what was checked against the evidence, what holds, what must change, what needs a " +
			`person's decision). Makes a review item of kind dejan.review.review in your session, or in \`workspace\` ` +
			`(${WORKSPACE_FROM}): \`name\` left out is \`Review of <work>\`. Answers \`{ review }\`. ${MAKER_NOTE}`,
		parameters: obj({
			workspace: opt(WorkspaceId),
			name: opt(described(str({ min: 1, max: 200 }), "The review's name; left out: `Review of <work>`.")),
			work: described(WorkId, "The work item reviewed: its id."),
			verdict: described(Verdict, "The review's verdict: approve, changes or decide."),
			findings: described(
				str({ min: 1, max: FINDINGS_MAX }),
				"The review's findings in Markdown: evidence checked, what holds, what must change, decisions needed.",
			),
		}),
		structuredOutputSchema: obj({ review: described(ReviewId, "The review item's id.") }),
		execute: async ({ workspace, name, work, verdict, findings }, _api, context) =>
			answered({
				review: await chord(
					(ctx) =>
						makeAsAgents(
							here,
							workspace,
							ReviewKind,
							{ name: name ?? `Review of ${work}`, input: { work, verdict, findings } },
							ctx,
						),
					context,
				),
			}),
	});
}

/** What `dejan__review__review__show` answers: a review's fields. */
const ShowAnswer = obj({
	work: described(str(), "The work item reviewed: its id."),
	verdict: described(Verdict, "The review's verdict: approve, changes or decide."),
	findings: described(str(), "The review's findings in Markdown."),
});

/** `dejan__review__review__show`: a review's fields. */
function showTool() {
	return defineTool({
		name: "show",
		description: `Reads a review's \`work\`, \`verdict\` and \`findings\` (${REVIEW_FROM}). Answers those fields.`,
		parameters: obj({ review: described(ReviewId, `The review's id: ${REVIEW_FROM}.`) }),
		structuredOutputSchema: ShowAnswer,
		replay: "safe",
		execute: async ({ review }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const item = await getThingWith(ReviewKind, review, "read", ctx);
					return { work: item.work.value, verdict: item.verdict.value, findings: item.findings.value };
				}, context),
			),
	});
}
