// The worker plugin on a session's worker: the tmux tools through the worker tools thing in effect, each while its
// switch is on (`switchedTools`), in the kind's namespace `dejan__worker__tools` with its own make, config and switch;
// and the work kind's tools (`thingTools`), always installed under `dejan__worker__work`. Code mode lists each
// namespace in every request in one line; how to use each comes on demand (`api("dejan__worker__work")`).

import { defineFacet } from "@earendil-works/pi-roam/v1";
import { switchedTools, switchesTools, thingTools } from "@earendil-works/pi-roam/v1/worker/harness";
import { WORKER_SWITCHES, WorkerToolsKind, WorkKind } from "./contract.ts";
import { WORKER_DESCRIPTION, WORKER_INSTRUCTIONS, workerTools } from "./tools.ts";
import { WORK_DESCRIPTION, WORK_INSTRUCTIONS, workTools } from "./work.ts";

export default defineFacet((_host, self) => {
	switchedTools(self, WorkerToolsKind, workerTools());
	switchesTools(self, WorkerToolsKind, {
		description: WORKER_DESCRIPTION,
		instructions: WORKER_INSTRUCTIONS,
		names: WORKER_SWITCHES,
		seed: "Worker tools",
	});
	thingTools(self, WorkKind, {
		description: WORK_DESCRIPTION,
		instructions: WORK_INSTRUCTIONS,
		tools: ({ here }) => workTools(here),
	});
});
