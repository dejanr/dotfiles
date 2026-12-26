// The review plugin on the server: the review tools kind's switches (`serveToolSwitches`), and the work, review and
// lesson kinds: their fields, one value per thing that the base stores, versions and retires with it (the things layer
// admits; nothing here checks a caller). The tools themselves act on the calling conversation's environment inside the
// session's worker (`tools.ts`, `work.ts`, `review.ts`, `lesson.ts`).

import { defineFacet, obj, type Static, str } from "@earendil-works/pi-roam/v1";
import { switchesValue } from "@earendil-works/pi-roam/v1/harness";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import { serveToolSwitches } from "@earendil-works/pi-roam/v1/server/harness";
import {
	LessonKind,
	LessonTopic,
	REVIEW_SWITCHES,
	ReviewKind,
	ReviewToolsKind,
	Verdict,
	WorkKind,
	WorkStatus,
} from "./contract.ts";
import { servePicker } from "./picker.ts";
import { reviewPlugin } from "./plugin.ts";
import { serveWatcher } from "./watcher.ts";

/** The review tools' switches, a value per thing (`switchesValue`). */
const ReviewSwitches = reviewPlugin.thingValue(ReviewToolsKind, "switches", switchesValue(REVIEW_SWITCHES));

/** The shape of a work item's stored fields. */
const WorkFields = obj({ session: str(), folder: str(), branch: str(), repo: str(), issue: str(), status: WorkStatus });

/** A work item's stored fields (see `WorkFields`). */
type WorkFields = Static<typeof WorkFields>;

/** What a work item's fields start as before `making` writes the input. */
const EMPTY_WORK: WorkFields = { session: "", folder: "", branch: "", repo: "", issue: "", status: "working" };

/** A work item's fields: empty until its work item is made, through `making` from its input. */
const WorkDetails = reviewPlugin.thingValue(WorkKind, "work-details", {
	version: 1,
	schema: WorkFields,
	empty: EMPTY_WORK,
});

/** The shape of a review's stored fields. */
const ReviewFields = obj({ work: str(), verdict: Verdict, findings: str() });

/** A review's stored fields (see `ReviewFields`). */
type ReviewFields = Static<typeof ReviewFields>;

/** What a review's fields start as before `making` writes the input. */
const EMPTY_REVIEW: ReviewFields = { work: "", verdict: "decide", findings: "" };

/** A review's fields: empty until its review is made, through `making` from its input. */
const ReviewDetails = reviewPlugin.thingValue(ReviewKind, "review-details", {
	version: 1,
	schema: ReviewFields,
	empty: EMPTY_REVIEW,
});

/** The shape of a lesson's stored fields. */
const LessonFields = obj({ rule: str(), why: str(), scope: str(), topic: LessonTopic, source: str() });

/** A lesson's stored fields (see `LessonFields`). */
type LessonFields = Static<typeof LessonFields>;

/** What a lesson's fields start as before `making` writes the input. */
const EMPTY_LESSON: LessonFields = { rule: "", why: "", scope: "", topic: "practice", source: "" };

/** A lesson's fields: empty until its lesson is made, through `making` from its input. */
const LessonDetails = reviewPlugin.thingValue(LessonKind, "lesson-details", {
	version: 1,
	schema: LessonFields,
	empty: EMPTY_LESSON,
});

export default defineFacet((host) => {
	serveToolSwitches(host, ReviewToolsKind, REVIEW_SWITCHES, ReviewSwitches);
	serveWatcher(host);
	servePicker(host);

	thingServer(host, WorkKind, {
		values: [WorkDetails],
		implement: ({ thing, self }) => {
			const value = WorkDetails.at(self, thing);
			const stored = value.value;
			return {
				session: () => self.derive([stored], ([{ session }]) => session),
				folder: () => self.derive([stored], ([{ folder }]) => folder),
				branch: () => self.derive([stored], ([{ branch }]) => branch),
				repo: () => self.derive([stored], ([{ repo }]) => repo),
				issue: () => self.derive([stored], ([{ issue }]) => issue),
				status: () => self.derive([stored], ([{ status }]) => status),
				setStatus: async ({ status }, ctx) => {
					await value.update((now) => {
						now.status = status;
						return now;
					}, ctx);
					return status;
				},
			};
		},
		making: async ({ thing, input }, ctx) => {
			await WorkDetails.start(
				thing,
				{
					session: input.session,
					folder: input.folder,
					branch: input.branch,
					repo: input.repo,
					issue: input.issue ?? "",
					status: input.status ?? "working",
				},
				ctx,
			);
		},
	});

	thingServer(host, ReviewKind, {
		values: [ReviewDetails],
		implement: ({ thing, self }) => {
			const stored = ReviewDetails.at(self, thing).value;
			return {
				work: () => self.derive([stored], ([{ work }]) => work),
				verdict: () => self.derive([stored], ([{ verdict }]) => verdict),
				findings: () => self.derive([stored], ([{ findings }]) => findings),
			};
		},
		making: async ({ thing, input }, ctx) => {
			await ReviewDetails.start(thing, { work: input.work, verdict: input.verdict, findings: input.findings }, ctx);
		},
	});

	thingServer(host, LessonKind, {
		values: [LessonDetails],
		implement: ({ thing, self }) => {
			const stored = LessonDetails.at(self, thing).value;
			return {
				rule: () => self.derive([stored], ([{ rule }]) => rule),
				why: () => self.derive([stored], ([{ why }]) => why),
				scope: () => self.derive([stored], ([{ scope }]) => scope),
				topic: () => self.derive([stored], ([{ topic }]) => topic),
				source: () => self.derive([stored], ([{ source }]) => source),
			};
		},
		making: async ({ thing, input }, ctx) => {
			await LessonDetails.start(
				thing,
				{
					rule: input.rule,
					why: input.why ?? "",
					scope: input.scope ?? "",
					topic: input.topic ?? "practice",
					source: input.source ?? "",
				},
				ctx,
			);
		},
	});
});
