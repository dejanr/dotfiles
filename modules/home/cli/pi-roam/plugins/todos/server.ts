// The Todos plugin on the server: the issue kind (its store, its fields and methods, its first row written before the
// commit that makes it) and the board workspace kind.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { thingServer, workspaceServer } from "@earendil-works/pi-roam/v1/server";
import { Board, IssueKind } from "./contract.ts";
import { IssueStore, serveStore } from "./store.ts";

export default defineFacet((host) => {
	serveStore(host);
	thingServer(host, IssueKind, {
		implement: ({ thing, self }) => {
			const store = self.get(IssueStore, {});
			// The issue's one row: one read, declared by whichever builder runs first.
			const read = () => self.liveQuery(store.rows.one, { issue: thing }, { first: 1 });
			let row: ReturnType<typeof read> | undefined;
			const theRow = () => {
				if (row === undefined) row = read();
				return row;
			};
			return {
				status: () => self.derive([theRow()], ([{ rows }]) => rows[0]?.status ?? "backlog"),
				priority: () => self.derive([theRow()], ([{ rows }]) => rows[0]?.priority ?? "medium"),
				assignee: () => self.derive([theRow()], ([{ rows }]) => rows[0]?.assignee ?? ""),
				description: () => self.derive([theRow()], ([{ rows }]) => rows[0]?.description ?? ""),
				move: ({ status }, ctx) => store.setStatus({ issue: thing, status }, ctx),
				assign: ({ assignee }, ctx) => store.setAssignee({ issue: thing, assignee }, ctx),
				setPriority: ({ priority }, ctx) => store.setPriority({ issue: thing, priority }, ctx),
				setDescription: ({ description }, ctx) => store.setDescription({ issue: thing, description }, ctx),
			};
		},
		/** A new issue's first row, before the commit that makes the thing; a throw makes nothing. */
		making: async ({ thing, input }, ctx) => {
			await (await ctx.get(IssueStore, {})).create(
				{
					issue: thing,
					status: input.status ?? "backlog",
					priority: input.priority ?? "medium",
					assignee: input.assignee ?? "",
					description: input.description ?? "",
				},
				ctx,
			);
		},
		/** Its row goes with it. The things layer may run this again; `clear` is safe to repeat. */
		deleted: async (thing, ctx) => {
			await (await ctx.get(IssueStore, {})).clear({ issue: thing }, ctx);
		},
	});
	workspaceServer(host, Board, {});
});
