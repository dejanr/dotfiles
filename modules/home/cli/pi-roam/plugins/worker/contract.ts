// The worker plugin's names: the worker tools kind (`dejan.worker.tools`, target §6) with one switch per tmux tool; the
// work kind (`dejan.worker.work`), one task handed to a coding agent in its own worktree and tmux session; the watcher
// (`dejan.worker.watcher`), what tells a session when a watched coding agent reports back; and the picker
// (`dejan.worker.picker`), what tells it of a board's issues, moving to `todo` for scheduling. Data only: every facet
// imports it.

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
import { workerPlugin } from "./plugin.ts";

// The plugin's message catalog, for translations (`translations`).
export { messages } from "./messages.ts";

/** The worker tools' switches, in the order Settings shows them: each the last part of its tool's name. */
export const WORKER_SWITCHES = ["sessions", "read", "send", "transcript"] as const;

/** The worker tools: one switch per tool; Use gives the agents those switched on. */
export const WorkerToolsKind = workerPlugin.thing("tools", toolSwitches(WORKER_SWITCHES, "Worker tools"));

/** A worker tools thing's id. */
export type WorkerToolsId = IdOf<typeof WorkerToolsKind>;

/** A work item's status, in the order its life goes. */
export const WORK_STATUSES = ["working", "review", "done"] as const;
/** One work item status (see `WORK_STATUSES`). */
export const WorkStatus = oneOf(...WORK_STATUSES);
/** One work item status (see `WORK_STATUSES`). */
export type WorkStatus = Static<typeof WorkStatus>;

/** The longest text a work item's fields keep: session names, folders, branches and issue ids. */
export const WORK_FIELD_MAX = 4_000;

/** A work item's one view (`dejan.worker.work`). */
export const WorkView = workerPlugin.view("work");

/** A work item: an issue or task handed to a coding agent in its own worktree and tmux session. */
export const WorkKind = workerPlugin.thing("work", {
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
 * The watcher, served on the server: the worker plugin's watch list, one row per work item whose coding agent's reports
 * are told to the calling session (a plugin input in its main conversation). A session's worker adds and removes
 * watches; the server's loop reads the coding agents' transcripts and tells the sessions.
 */
export const Watcher = workerPlugin.remote("watcher", {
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

/** One picked board: its workspace, the repository its work is for, and the Pi session told of its issues. */
export const PickRow = obj({
	board: described(str(), "The board's workspace id."),
	repo: described(str(), "The git repository folder the board's work is for."),
	session: described(str(), "The Pi session told when an issue changes or moves to todo."),
});

/** One picked board (see `PickRow`). */
export type PickRow = Static<typeof PickRow>;

/**
 * The picker, served on the server: the boards a session's agents picked. The server's loop lists the board's
 * `dejan.todos.issue` things and reads each one's `status`: a new issue is told to the session (so the worker can
 * define and refine it), an issue moved to `todo` is told again for the session to schedule the work. Every change is
 * sent into the session's main conversation as a plugin input.
 */
export const Picker = workerPlugin.remote("picker", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({ session: SessionId }),
	state: {},
	methods: {
		/** Picks a board for the calling session, for work in repository `repo`. */
		pick: method(obj({ board: str({ min: 1, max: 200 }), repo: str({ min: 1, max: 4096 }) })),
		/** Stops picking `board` and forgets the issues it told of. */
		unpick: method(obj({ board: str({ min: 1, max: 200 }) })),
		/** Lists the picked boards. */
		list: method(obj({}), arr(PickRow)),
	},
});
