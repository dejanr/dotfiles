// The pi session transcript reading: the session folder's encoding and the messages parsed out of a session's JSONL.
import assert from "node:assert/strict";
import { homedir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { sessionDirOf, transcriptOf } from "../pi-session.ts";

/** One JSONL line of a pi session. */
const line = (value: unknown) => JSON.stringify(value);

it("keeps the text and tool calls of user and assistant messages, oldest first", () => {
	const jsonl = [
		line({ type: "session", id: "s1" }),
		line({ type: "model_change", provider: "x", modelId: "y" }),
		line({ type: "message", timestamp: "t1", message: { role: "user", content: [{ type: "text", text: "do it" }] } }),
		line({
			type: "message",
			timestamp: "t2",
			message: {
				role: "assistant",
				content: [
					{ type: "thinking", thinking: "hm" },
					{ type: "text", text: "working" },
					{ type: "toolCall", name: "bash" },
				],
			},
		}),
		line({ type: "message", timestamp: "t3", message: { role: "toolResult", toolName: "bash", content: [] } }),
		line({
			type: "message",
			timestamp: "t4",
			message: { role: "assistant", content: [{ type: "text", text: "done" }] },
		}),
	].join("\n");
	assert.deepEqual(transcriptOf(jsonl, 10), [
		{ role: "user", at: "t1", text: "do it", tools: [] },
		{ role: "assistant", at: "t2", text: "working", tools: ["bash"] },
		{ role: "assistant", at: "t4", text: "done", tools: [] },
	]);
});

it("returns the last `limit` messages, skipping lines that are not JSON and messages without text or tools", () => {
	const jsonl = [
		"not json",
		line({ type: "message", timestamp: "t1", message: { role: "user", content: [{ type: "text", text: "one" }] } }),
		line({
			type: "message",
			timestamp: "t2",
			message: { role: "assistant", content: [{ type: "thinking", thinking: "x" }] },
		}),
		line({
			type: "message",
			timestamp: "t3",
			message: { role: "assistant", content: [{ type: "text", text: "two" }] },
		}),
	].join("\n");
	assert.deepEqual(
		transcriptOf(jsonl, 1).map((message) => message.text),
		["two"],
	);
});

it("names a session folder after the worktree's path, as pi does", () => {
	assert.equal(
		sessionDirOf("/home/anna/worktrees/dejli/fix.thing:x"),
		join(homedir(), ".pi", "agent", "sessions", "--home-anna-worktrees-dejli-fix.thing-x--"),
	);
});
