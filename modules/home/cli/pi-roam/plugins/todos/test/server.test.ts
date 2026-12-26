// The issue kind on the server: who gets what (Write includes Read, a Viewer only reads), moving, assigning, setting the
// priority and the description, the make's start written by making, and the row gone with the thing.
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, until, Workspace } from "@earendil-works/pi-roam/v1";
import { type KindServer, kindServer, refused, within } from "@earendil-works/pi-roam/v1/testing";
import { IssueKind } from "../contract.ts";
import { todosPlugin } from "../plugin.ts";
import todosServer from "../server.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

let k: KindServer<typeof IssueKind>;
beforeEach(async () => {
	k = await kindServer({ name: todosPlugin.name, root: ROOT, server: todosServer }, IssueKind, context);
});
afterEach(() => k.close());

describe("who gets what", () => {
	it("gives a Participant Write, which includes Read and the issue's controls", async () => {
		const ann = await k.person("Ann");
		const issue = await k.thingIn(k.pi);
		await k.role(k.pi, issue, { kind: "person", person: ann.person }, "participant");
		assert.deepEqual(await k.granted(ann, k.pi, issue), [
			"assign",
			"assignee",
			"description",
			"move",
			"priority",
			"read",
			"setDescription",
			"setPriority",
			"status",
			"write",
		]);
	});

	it("leaves a Viewer a reader", async () => {
		const ann = await k.person("Ann");
		const issue = await k.thingIn(k.pi);
		await k.role(k.pi, issue, { kind: "person", person: ann.person }, "viewer");
		await k.holding(ann, k.pi, issue, async (ref) => {
			assert.equal(ref.move, undefined);
			assert.equal(ref.assign, undefined);
			assert.notEqual(ref.status, undefined);
			assert.notEqual(ref.description, undefined);
		});
	});
});

describe("working on an issue", () => {
	it("moves it, assigns it, sets its priority and its description", async () => {
		const ann = await k.person("Ann");
		const issue = await k.thingIn(k.pi);
		await k.holding(ann, k.pi, issue, async (ref, ctx) => {
			assert.equal(await ref.move!({ status: "in-progress" }, ctx), "in-progress");
			await until(ref.status!, (status) => status === "in-progress", within("the status", ctx));
			assert.equal(await ref.assign!({ assignee: "Ann" }, ctx), "Ann");
			await until(ref.assignee!, (assignee) => assignee === "Ann", within("the assignee", ctx));
			assert.equal(await ref.setPriority!({ priority: "urgent" }, ctx), "urgent");
			await until(ref.priority!, (priority) => priority === "urgent", within("the priority", ctx));
			assert.equal(await ref.setDescription!({ description: "Ship the board" }, ctx), "Ship the board");
			await until(ref.description!, (text) => text === "Ship the board", within("the description", ctx));
		});
	});

	it("refuses a status that is no column", async () => {
		const ann = await k.person("Ann");
		const issue = await k.thingIn(k.pi);
		await k.holding(ann, k.pi, issue, async (ref, ctx) => {
			await refused(ref.move!({ status: "nope" as never }, ctx), "invalid");
		});
	});

	it("starts at the make's fields, made by a Participant", async () => {
		const ann = await k.person("Ann");
		await k.role(k.pi, k.pi, { kind: "person", person: ann.person }, "participant");
		const issue = await k.host.root(
			async (ctx) => {
				const pi = await ctx.get(Workspace, { workspace: k.pi });
				await until(pi.state, () => pi.makeThing !== undefined, within("Make in Pi", ctx));
				const input = { status: "todo", priority: "high", assignee: "Ann", description: "First" };
				return (await pi.makeThing!({ kind: IssueKind.name, name: "Set up the board", input }, ctx)).thing;
			},
			context,
			{ principal: ann },
		);
		await k.holding(ann, k.pi, issue, async (ref, ctx) => {
			await until(ref.status!, (status) => status === "todo", within("the status", ctx));
			await until(ref.priority!, (priority) => priority === "high", within("the priority", ctx));
			await until(ref.assignee!, (assignee) => assignee === "Ann", within("the assignee", ctx));
			await until(ref.description!, (text) => text === "First", within("the description", ctx));
		});
	});
});
