// The review plugin on a session's worker: the review tools through the review tools thing in effect, each while its
// switch is on (`switchedTools`), in the kind's namespace `dejan__review__tools` with its own make, config and switch;
// and the work, review and lesson kinds' tools (`thingTools`), always installed under `dejan__review__work`,
// `dejan__review__review` and `dejan__review__lesson`. Code mode lists each namespace in every request in one line;
// how to use each comes on demand (`api("dejan__review__work")`).

import { defineFacet } from "@earendil-works/pi-roam/v1";
import { switchedTools, switchesTools, thingTools } from "@earendil-works/pi-roam/v1/worker/harness";
import { LessonKind, REVIEW_SWITCHES, ReviewKind, ReviewToolsKind, WorkKind } from "./contract.ts";
import { LESSONS_DESCRIPTION, LESSONS_INSTRUCTIONS, lessonTools } from "./lesson.ts";
import { REVIEWS_DESCRIPTION, REVIEWS_INSTRUCTIONS, reviewTools } from "./review.ts";
import { REVIEW_DESCRIPTION, REVIEW_INSTRUCTIONS, reviewTools as toolsOf } from "./tools.ts";
import { WORK_DESCRIPTION, WORK_INSTRUCTIONS, workTools } from "./work.ts";

export default defineFacet((_host, self) => {
	switchedTools(self, ReviewToolsKind, toolsOf());
	switchesTools(self, ReviewToolsKind, {
		description: REVIEW_DESCRIPTION,
		instructions: REVIEW_INSTRUCTIONS,
		names: REVIEW_SWITCHES,
		seed: "Review tools",
	});
	thingTools(self, WorkKind, {
		description: WORK_DESCRIPTION,
		instructions: WORK_INSTRUCTIONS,
		tools: ({ here }) => workTools(here),
	});
	thingTools(self, ReviewKind, {
		description: REVIEWS_DESCRIPTION,
		instructions: REVIEWS_INSTRUCTIONS,
		tools: ({ here }) => reviewTools(here),
	});
	thingTools(self, LessonKind, {
		description: LESSONS_DESCRIPTION,
		instructions: LESSONS_INSTRUCTIONS,
		tools: ({ here }) => lessonTools(here),
	});
});
