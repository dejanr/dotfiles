// The agents' lesson tools (`dejan__review__lesson__make`, `__show`), behind code mode in the namespace
// `dejan__review__lesson`: a lesson item kind, a best practice, decision or architecture fact learned from review work
// and kept for the next review. Lessons are listed with `pi__things__workspace__things` (kind
// `dejan__review__lesson`) and read one by one with `show`; `scope` names the repository's folder name (`dejli`) or is
// empty for every repository. Made through the things layer as the session's agents (`makeAsAgents`, `getThingWith`).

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
import { LESSON_TEXT_MAX, LessonId, LessonKind, LessonTopic, WORK_FIELD_MAX } from "./contract.ts";

/** The namespace's one line in every request's `codemode` section. */
export const LESSONS_DESCRIPTION =
	"Lessons: best practices, decisions and architecture facts learned from review work, to use in the next review.";

/** What every lesson tool needs, on demand (`api("dejan__review__lesson")`). */
export const LESSONS_INSTRUCTIONS =
	`\`lesson\` comes from make's answer or ${agentTool(Workspace.name, "things")}. ` +
	"List them with `pi__things__workspace__things` (kind `dejan__review_lesson`), then read one with `show`: it applies" +
	" to a repository when its `scope` is empty or the repository's folder name.";

/** Where a lesson's id comes from, as the tools' descriptions say it. */
const LESSON_FROM = `\`lesson\` from make's answer or ${agentTool(Workspace.name, "things")}`;

/** The lesson tools of a session's agents. */
export function lessonTools(here: SessionObjects["here"]) {
	return [makeTool(here), showTool()];
}

/** `dejan__review__lesson__make`: records a lesson. */
function makeTool(here: SessionObjects["here"]) {
	return defineTool({
		name: "make",
		description:
			`Makes a lesson of kind dejan.review.lesson in your session, or in \`workspace\` (${WORKSPACE_FROM}): ` +
			"`name` is its short title, `rule` the lesson itself (what to do or know), `why` the reason, `scope` the " +
			"repository's folder name it applies to (left out: every repository), `topic` what kind of lesson it is " +
			"(practice, decision or architecture; default practice), `source` where it came from (a work item or issue " +
			`id). Answers \`{ lesson }\`. ${MAKER_NOTE}`,
		parameters: obj({
			workspace: opt(WorkspaceId),
			name: described(str({ min: 1, max: 200 }), "The lesson's short title."),
			rule: described(str({ min: 1, max: LESSON_TEXT_MAX }), "The lesson: what to do or know."),
			why: opt(described(str({ min: 1, max: LESSON_TEXT_MAX }), "Why: the reason behind the rule.")),
			scope: opt(
				described(
					str({ min: 1, max: 200 }),
					"The repository's folder name it applies to (e.g. `dejli`); left out: every repository.",
				),
			),
			topic: opt(
				described(LessonTopic, "What kind of lesson: practice, decision or architecture (default practice)."),
			),
			source: opt(described(str({ min: 1, max: WORK_FIELD_MAX }), "Where it came from: a work item or issue id.")),
		}),
		structuredOutputSchema: obj({ lesson: described(LessonId, "The lesson item's id.") }),
		execute: async ({ workspace, name, rule, why, scope, topic, source }, _api, context) =>
			answered({
				lesson: await chord(
					(ctx) =>
						makeAsAgents(
							here,
							workspace,
							LessonKind,
							{
								name,
								input: {
									rule,
									...(why === undefined ? {} : { why }),
									...(scope === undefined ? {} : { scope }),
									...(topic === undefined ? {} : { topic }),
									...(source === undefined ? {} : { source }),
								},
							},
							ctx,
						),
					context,
				),
			}),
	});
}

/** What `dejan__review__lesson__show` answers: a lesson's fields. */
const ShowAnswer = obj({
	rule: described(str(), "The lesson: what to do or know."),
	why: described(str(), "Why: the reason behind the rule (empty when none was given)."),
	scope: described(str(), "The repository's folder name it applies to; empty: every repository."),
	topic: described(LessonTopic, "What kind of lesson: practice, decision or architecture."),
	source: described(str(), "Where it came from: a work item or issue id (empty when none)."),
});

/** `dejan__review__lesson__show`: a lesson's fields. */
function showTool() {
	return defineTool({
		name: "show",
		description: `Reads a lesson's \`rule\`, \`why\`, \`scope\`, \`topic\` and \`source\` (${LESSON_FROM}). Answers those fields.`,
		parameters: obj({ lesson: described(LessonId, `The lesson's id: ${LESSON_FROM}.`) }),
		structuredOutputSchema: ShowAnswer,
		replay: "safe",
		execute: async ({ lesson }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const item = await getThingWith(LessonKind, lesson, "read", ctx);
					return {
						rule: item.rule.value,
						why: item.why.value,
						scope: item.scope.value,
						topic: item.topic.value,
						source: item.source.value,
					};
				}, context),
			),
	});
}
