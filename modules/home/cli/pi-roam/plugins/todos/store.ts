// The issue store: one row per issue, keyed by the thing's id (its name and links are the things layer's). Server code
// of this plugin only: it checks no caller (the things layer admits them).
import { eq, type FacetHost, method, obj, type PiRoamPrincipal, queries, query, str } from "@earendil-works/pi-roam/v1";
import { IssueId, Priority, Status } from "./contract.ts";
import { todosPlugin } from "./plugin.ts";

/** Every issue's board fields, its named query and every write. */
export const IssueStore = todosPlugin.local("store", {
	version: 1,
	params: {},
	members: {
		/** Issue `issue`'s row. */
		rows: queries(obj({ status: Status, priority: Priority, assignee: str(), description: str() }), {
			one: obj({ issue: IssueId }),
		}),
		/** Writes a new issue's row. */
		create: method(obj({ issue: IssueId, status: Status, priority: Priority, assignee: str(), description: str() })),
		/** Sets its column; answers the column set. */
		setStatus: method(obj({ issue: IssueId, status: Status }), Status),
		/** Sets its priority; answers the priority set. */
		setPriority: method(obj({ issue: IssueId, priority: Priority }), Priority),
		/** Sets its assignee; answers the assignee set. */
		setAssignee: method(obj({ issue: IssueId, assignee: str() }), str()),
		/** Replaces its description; answers the description set. */
		setDescription: method(obj({ issue: IssueId, description: str() }), str()),
		/** Removes an issue's row. Safe to repeat. */
		clear: method(obj({ issue: IssueId })),
	},
});

/** One row per issue. */
const Rows = todosPlugin.table("rows", {
	version: 1,
	columns: { issue: IssueId, status: str(), priority: str(), assignee: str(), description: str() },
	key: ["issue"],
});

/** What a missing row starts as. */
const BLANK = { status: "backlog", priority: "medium", assignee: "", description: "" };

/** Serves `IssueStore` on `host`. */
export function serveStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(IssueStore, (_params, self) => {
		const rows = self.table(Rows);
		return {
			rows: self.queries(
				rows,
				{
					map: ({ status, priority, assignee, description }) => ({
						status: status as Status,
						priority: priority as Priority,
						assignee,
						description,
					}),
					reads: ["status", "priority", "assignee", "description"],
				},
				{ one: ({ issue }: { issue: IssueId }) => query(Rows).where((row) => eq(row.issue, issue)) },
			),
			create: ({ issue, status, priority, assignee, description }, ctx) =>
				self.tx(async (tx) => {
					if ((await tx.get(rows, { issue })) === undefined) {
						tx.put(rows, { issue, status, priority, assignee, description });
					} else {
						tx.update(rows, { issue }, { status, priority, assignee, description });
					}
					return null;
				}, ctx),
			setStatus: ({ issue, status }, ctx) =>
				self.tx(async (tx) => {
					const row = await tx.get(rows, { issue });
					if (row === undefined) tx.put(rows, { issue, ...BLANK, status });
					else tx.update(rows, { issue }, { status });
					return status;
				}, ctx),
			setPriority: ({ issue, priority }, ctx) =>
				self.tx(async (tx) => {
					const row = await tx.get(rows, { issue });
					if (row === undefined) tx.put(rows, { issue, ...BLANK, priority });
					else tx.update(rows, { issue }, { priority });
					return priority;
				}, ctx),
			setAssignee: ({ issue, assignee }, ctx) =>
				self.tx(async (tx) => {
					const row = await tx.get(rows, { issue });
					if (row === undefined) tx.put(rows, { issue, ...BLANK, assignee });
					else tx.update(rows, { issue }, { assignee });
					return assignee;
				}, ctx),
			setDescription: ({ issue, description }, ctx) =>
				self.tx(async (tx) => {
					const row = await tx.get(rows, { issue });
					if (row === undefined) tx.put(rows, { issue, ...BLANK, description });
					else tx.update(rows, { issue }, { description });
					return description;
				}, ctx),
			clear: ({ issue }, ctx) =>
				self.tx(async (tx) => {
					tx.delete(rows, { issue });
					return null;
				}, ctx),
		};
	});
}
