// The agents' review tools' installed names: named under the review tools kind (`dejan.worker.tools`), beside its own
// make, config and switch. Data only.

import { agentTool } from "@earendil-works/pi-roam/v1";
import { WorkerToolsKind } from "./contract.ts";

/** `dejan__worker__tools__sessions`: the tmux sessions and their windows. */
export const SESSIONS_TOOL = agentTool(WorkerToolsKind.name, "sessions");

/** `dejan__worker__tools__read`: a tmux window's screen and history. */
export const READ_TOOL = agentTool(WorkerToolsKind.name, "read");

/** `dejan__worker__tools__send`: text typed into a tmux window. */
export const SEND_TOOL = agentTool(WorkerToolsKind.name, "send");

/** `dejan__worker__tools__transcript`: the pi coding agent's transcript for a window's folder. */
export const TRANSCRIPT_TOOL = agentTool(WorkerToolsKind.name, "transcript");
