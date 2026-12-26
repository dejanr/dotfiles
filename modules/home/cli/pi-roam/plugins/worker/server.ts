// The worker plugin on the server: the worker tools kind's switches (`serveToolSwitches`), the work kind (its fields,
// one value per thing that the base stores, versions and retires with it), the watcher and the picker. The things layer
// admits; nothing here checks a caller. The tools themselves act on the calling conversation's environment inside the
// session's worker (`tools.ts`, `work.ts`).

import { defineFacet, obj, type Static, str } from "@earendil-works/pi-roam/v1";
import { switchesValue } from "@earendil-works/pi-roam/v1/harness";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import { serveToolSwitches } from "@earendil-works/pi-roam/v1/server/harness";
import { WORKER_SWITCHES, WorkerToolsKind, WorkKind, WorkStatus } from "./contract.ts";
import { servePicker } from "./picker.ts";
import { workerPlugin } from "./plugin.ts";
import { serveWatcher } from "./watcher.ts";

/** The worker tools' switches, a value per thing (`switchesValue`). */
const WorkerSwitches = workerPlugin.thingValue(WorkerToolsKind, "switches", switchesValue(WORKER_SWITCHES));

/** The shape of a work item's stored fields. */
const WorkFields = obj({ session: str(), folder: str(), branch: str(), repo: str(), issue: str(), status: WorkStatus });

/** A work item's stored fields (see `WorkFields`). */
type WorkFields = Static<typeof WorkFields>;

/** What a work item's fields start as before `making` writes the input. */
const EMPTY_WORK: WorkFields = { session: "", folder: "", branch: "", repo: "", issue: "", status: "working" };

/** A work item's fields: empty until its work item is made, through `making` from its input. */
const WorkDetails = workerPlugin.thingValue(WorkKind, "work-details", {
	version: 1,
	schema: WorkFields,
	empty: EMPTY_WORK,
});

export default defineFacet((host) => {
	serveToolSwitches(host, WorkerToolsKind, WORKER_SWITCHES, WorkerSwitches);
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
});
