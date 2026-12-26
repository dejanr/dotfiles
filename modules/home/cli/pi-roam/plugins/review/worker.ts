// The review plugin on a session's worker: the review and lesson kinds' tools (`thingTools`), always installed under
// `dejan__review__review` and `dejan__review__lesson`. Code mode lists each namespace in every request in one line; how
// to use each comes on demand (`api("dejan__review__review")`).

import { defineFacet } from "@earendil-works/pi-roam/v1";
import { thingTools } from "@earendil-works/pi-roam/v1/worker/harness";
import { LessonKind, ReviewKind } from "./contract.ts";
import { LESSONS_DESCRIPTION, LESSONS_INSTRUCTIONS, lessonTools } from "./lesson.ts";
import { REVIEWS_DESCRIPTION, REVIEWS_INSTRUCTIONS, reviewTools } from "./review.ts";

export default defineFacet((_host, self) => {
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
