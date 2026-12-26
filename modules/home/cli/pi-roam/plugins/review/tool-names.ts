// The agents' review tools' installed names: named under the review tools kind (`dejan.review.tools`), beside its own
// make, config and switch. Data only.

import { agentTool } from "@earendil-works/pi-roam/v1";
import { ReviewToolsKind } from "./contract.ts";

/** `dejan__review__tools__sessions`: the tmux sessions and their windows. */
export const SESSIONS_TOOL = agentTool(ReviewToolsKind.name, "sessions");

/** `dejan__review__tools__read`: a tmux window's screen and history. */
export const READ_TOOL = agentTool(ReviewToolsKind.name, "read");

/** `dejan__review__tools__send`: text typed into a tmux window. */
export const SEND_TOOL = agentTool(ReviewToolsKind.name, "send");

/** `dejan__review__tools__transcript`: the pi coding agent's transcript for a window's folder. */
export const TRANSCRIPT_TOOL = agentTool(ReviewToolsKind.name, "transcript");
