// The plugin's names: the review tools kind (`dejan.review.tools`, target §6) with one switch per review tool; the work
// kind (`dejan.review.work`), a task handed to a coding agent in its own worktree and tmux session; the review kind
// (`dejan.review.review`), one recorded review of a work item; the lesson kind (`dejan.review.lesson`), a best
// practice, decision or architecture fact learned from review work; and the watcher (`dejan.review.watcher`), what
// tells a Pi session when a watched coding agent reports back. Data only: every facet imports it.

import {
	arr,
	described,
	type IdOf,
	method,
	obj,
	oneOf,
	opt,
	participant,
	Server,
	SessionId,
	type Static,
	str,
	viewer,
} from "@earendil-works/pi-roam/v1";
import { toolSwitches } from "@earendil-works/pi-roam/v1/harness";
import { messages } from "./messages.ts";
import { reviewPlugin } from "./plugin.ts";

// The plugin's message catalog, for translations (`translations`).
export { messages } from "./messages.ts";

/** The review tools' switches, in the order Settings shows them: each the last part of its tool's name. */
export const REVIEW_SWITCHES = ["sessions", "read", "send", "transcript"] as const;

/** The review tools: one switch per tool; Use gives the agents those switched on. */
export const ReviewToolsKind = reviewPlugin.thing("tools", toolSwitches(REVIEW_SWITCHES, "Review tools"));

/** A review tools thing's id. */
export type ReviewToolsId = IdOf<typeof ReviewToolsKind>;

/** A work item's status, in the order its life goes. */
export const WORK_STATUSES = ["working", "review", "done"] as const;
/** One work item status (see `WORK_STATUSES`). */
export const WorkStatus = oneOf(...WORK_STATUSES);
/** One work item status (see `WORK_STATUSES`). */
export type WorkStatus = Static<typeof WorkStatus>;

/** The longest text a work item's fields keep: session names, folders, branches and issue ids. */
export const WORK_FIELD_MAX = 4_000;

/** A work item's one view (`dejan.review.work`). */
export const WorkView = reviewPlugin.view("work");

/** A work item: an issue or task handed to a coding agent in its own worktree and tmux session. */
export const WorkKind = reviewPlugin.thing("work", {
	version: 1,
	make: { atLeast: participant },
	state: {
		/** The tmux session the coding agent runs in (named like its worktree's folder). */
		session: str(),
		/** The worktree folder the tmux session starts in. */
		folder: str(),
		/** The git branch the worktree has checked out. */
		branch: str(),
		/** The git repository the worktree belongs to. */
		repo: str(),
		/** The Todos issue id the work is for ("" none). */
		issue: str(),
		/** Where the work stands: working, in review, or done. */
		status: WorkStatus,
	},
	methods: {
		/** Moves the work item to another status; answers the status set. */
		setStatus: method(obj({ status: WorkStatus }), WorkStatus),
	},
	ticks: {
		read: {
			label: messages.message("tickRead"),
			gives: ["session", "folder", "branch", "repo", "issue", "status"],
			atLeast: viewer,
		},
		write: {
			label: messages.message("tickWrite"),
			gives: ["read", "setStatus"],
			atLeast: participant,
		},
	},
	input: obj({
		session: str({ max: WORK_FIELD_MAX }),
		folder: str({ max: WORK_FIELD_MAX }),
		branch: str({ max: WORK_FIELD_MAX }),
		repo: str({ max: WORK_FIELD_MAX }),
		issue: opt(str({ max: WORK_FIELD_MAX })),
		status: opt(WorkStatus),
	}),
});

/** A work item's id. */
export type WorkId = IdOf<typeof WorkKind>;
/** A work item's id, as a schema. */
export const WorkId = str<WorkId>();

/** A review's verdict: approved, changes asked for, or a person's decision needed. */
export const VERDICTS = ["approve", "changes", "decide"] as const;
/** One verdict (see `VERDICTS`). */
export const Verdict = oneOf(...VERDICTS);
/** One verdict (see `VERDICTS`). */
export type Verdict = Static<typeof Verdict>;

/** The longest findings text a review keeps, in characters. */
export const FINDINGS_MAX = 200_000;

/** A review's one view (`dejan.review.review`). */
export const ReviewView = reviewPlugin.view("review");

/** A review: one recorded review of a work item, its verdict and findings. */
export const ReviewKind = reviewPlugin.thing("review", {
	version: 1,
	make: { atLeast: participant },
	state: {
		/** The work item reviewed (`dejan.review.work`'s id). */
		work: str(),
		/** The review's verdict: approve, changes or decide. */
		verdict: Verdict,
		/** The review's findings, in Markdown: what was checked, what holds, what must change, what needs a decision. */
		findings: str(),
	},
	ticks: {
		read: {
			label: messages.message("tickRead"),
			gives: ["work", "verdict", "findings"],
			atLeast: viewer,
		},
		write: {
			label: messages.message("tickReview"),
			gives: ["read"],
			atLeast: participant,
		},
	},
	input: obj({
		work: str({ max: WORK_FIELD_MAX }),
		verdict: Verdict,
		findings: str({ max: FINDINGS_MAX }),
	}),
});

/** A review's id. */
export type ReviewId = IdOf<typeof ReviewKind>;
/** A review's id, as a schema. */
export const ReviewId = str<ReviewId>();

/** A lesson's topic: a best practice, a decision, or an architecture fact. */
export const LESSON_TOPICS = ["practice", "decision", "architecture"] as const;
/** One lesson topic (see `LESSON_TOPICS`). */
export const LessonTopic = oneOf(...LESSON_TOPICS);
/** One lesson topic (see `LESSON_TOPICS`). */
export type LessonTopic = Static<typeof LessonTopic>;

/** The longest text a lesson's fields keep, in characters. */
export const LESSON_TEXT_MAX = 20_000;

/** A lesson's one view (`dejan.review.lesson`). */
export const LessonView = reviewPlugin.view("lesson");

/** A lesson: a best practice, decision or architecture fact learned from review work, kept to use in the next one. */
export const LessonKind = reviewPlugin.thing("lesson", {
	version: 1,
	make: { atLeast: participant },
	state: {
		/** The lesson itself: what to do or know, one sentence or a short paragraph. */
		rule: str(),
		/** Why: the reason behind the rule ("" when none given). */
		why: str(),
		/** Where it applies: a repository's folder name (e.g. `dejli`), or "" for every repository. */
		scope: str(),
		/** What kind of lesson it is: practice, decision or architecture. */
		topic: LessonTopic,
		/** Where it came from: a work item or issue id, or "" (""). */
		source: str(),
	},
	ticks: {
		read: {
			label: messages.message("tickRead"),
			gives: ["rule", "why", "scope", "topic", "source"],
			atLeast: viewer,
		},
		write: {
			label: messages.message("tickLesson"),
			gives: ["read"],
			atLeast: participant,
		},
	},
	input: obj({
		rule: str({ max: LESSON_TEXT_MAX }),
		why: opt(str({ max: LESSON_TEXT_MAX })),
		scope: opt(str({ max: 200 })),
		topic: opt(LessonTopic),
		source: opt(str({ max: WORK_FIELD_MAX })),
	}),
});

/** A lesson's id. */
export type LessonId = IdOf<typeof LessonKind>;
/** A lesson's id, as a schema. */
export const LessonId = str<LessonId>();

/** One watched work item: its tmux session and worktree folder, the Pi session told, and the last message already told. */
export const WatchRow = obj({
	work: described(str(), "The work item watched: its id."),
	tmux: described(str(), "The tmux session the coding agent runs in."),
	folder: described(str(), "The worktree folder the coding agent works in."),
	session: described(str(), "The Pi session told when the coding agent reports back."),
	seenAt: described(str(), "When the last told assistant message was written (ISO time; empty: none told yet)."),
});

/** One watched work item (see `WatchRow`). */
export type WatchRow = Static<typeof WatchRow>;

/**
 * The watcher, served on the server: the review plugin's own watch list, one row per work item whose coding agent's
 * reports are told to the calling session (a plugin input in its main conversation). A session's worker adds and
 * removes watches; the server's loop reads the coding agents' transcripts and tells the sessions.
 */
export const Watcher = reviewPlugin.remote("watcher", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({ session: SessionId }),
	state: {},
	methods: {
		/** Starts watching work item `work`: its coding agent's reports are told to the calling session. */
		watch: method(obj({ work: WorkId, tmux: str({ min: 1, max: 300 }), folder: str({ min: 1, max: 4096 }) })),
		/** Stops watching work item `work`. */
		unwatch: method(obj({ work: WorkId })),
		/** Lists the watches: every watched work item, its coding agent and the session told. */
		list: method(obj({}), arr(WatchRow)),
	},
});

/** One picked board: its workspace, the repository its work is for, and the Pi session told of new issues. */
export const PickRow = obj({
	board: described(str(), "The board's workspace id."),
	repo: described(str(), "The git repository folder the board's work is for."),
	session: described(str(), "The Pi session told when a new issue appears on the board."),
});

/** One picked board (see `PickRow`). */
export type PickRow = Static<typeof PickRow>;

/**
 * The picker, served on the server: the boards a session's agents picked up new issues from. The server's loop lists
 * the board's `dejan.todos.issue` things and, when one appears that the session was not told of yet, sends the issue
 * into the session's main conversation as a plugin input.
 */
export const Picker = reviewPlugin.remote("picker", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({ session: SessionId }),
	state: {},
	methods: {
		/** Picks a board for the calling session: new issues on `board` are told to it, for work in `repo`. */
		pick: method(obj({ board: str({ min: 1, max: 200 }), repo: str({ min: 1, max: 4096 }) })),
		/** Stops picking `board` and forgets the issues already told of on it. */
		unpick: method(obj({ board: str({ min: 1, max: 200 }) })),
		/** Lists the picked boards. */
		list: method(obj({}), arr(PickRow)),
	},
});
