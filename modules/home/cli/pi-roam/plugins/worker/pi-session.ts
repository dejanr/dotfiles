// The pi coding agent's own session transcripts on the conversation's machine: its session folder for a worktree's
// folder (`~/.pi/agent/sessions/--<cwd>--/`, pi's own encoding), its newest session file and the messages read from it.
// Shared by the transcript tool (`tools.ts`) and the evidence tool (`work.ts`).

import { homedir } from "node:os";
import { join } from "node:path";
import { arr, type Context, described, invalid, obj, type Static, str } from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/worker";

/** One message of a pi coding agent's transcript: when, what it said, which tools it called. */
export const TranscriptMessage = obj({
	role: described(str(), "The message's role: `user` or `assistant`."),
	at: described(str(), "When the message was written (ISO time)."),
	text: described(str(), "The message's text, thinking left out (empty when it only called tools)."),
	tools: described(arr(str()), "The tools the message called, in order (none for a user message)."),
});

/** One message of a pi coding agent's transcript (see `TranscriptMessage`). */
export type TranscriptMessage = Static<typeof TranscriptMessage>;

/** The pi coding agent's session folder for `folder` (`--<cwd with / and : as ->--`, pi's own encoding). */
export function sessionDirOf(folder: string): string {
	const slug = `--${folder.replace(/^[/\\]/, "").replace(/[/\\:]/g, "-")}--`;
	return join(homedir(), ".pi", "agent", "sessions", slug);
}

/** The last `limit` messages that have text or tool calls, oldest first, from a pi session's JSONL. */
export function transcriptOf(jsonl: string, limit: number): TranscriptMessage[] {
	const messages: TranscriptMessage[] = [];
	for (const line of jsonl.split("\n")) {
		if (line.trim().length === 0) continue;
		let entry: unknown;
		try {
			entry = JSON.parse(line);
		} catch {
			continue;
		}
		const record = entry as { type?: string; timestamp?: string; message?: { role?: string; content?: unknown } };
		if (record.type !== "message" || record.message === undefined) continue;
		const { role, content } = record.message;
		if (role !== "user" && role !== "assistant") continue;
		const parts = Array.isArray(content) ? (content as { type?: string; text?: string; name?: string }[]) : [];
		const text = parts
			.filter((part) => part.type === "text" && typeof part.text === "string")
			.map((part) => part.text as string)
			.join("\n")
			.trim();
		const tools = parts
			.filter((part) => part.type === "toolCall" && typeof part.name === "string")
			.map((part) => part.name as string);
		if (text.length === 0 && tools.length === 0) continue;
		messages.push({ role, at: record.timestamp ?? "", text, tools });
	}
	return messages.slice(-limit);
}

/** The newest session file in the pi session folder for `folder`, or why there is none. */
async function newestSessionFile(
	env: ExecutionEnv,
	folder: string,
	context: Context,
): Promise<{ ok: true; file: string } | { ok: false; why: string }> {
	const dir = sessionDirOf(folder);
	const listed = await env.listDir(dir, context);
	if (!listed.ok) return { ok: false, why: `no pi session folder for ${folder} (${dir}): ${listed.error.message}` };
	const files = listed.value
		.filter((file) => file.kind === "file" && file.name.endsWith(".jsonl"))
		.sort((a, b) => b.mtimeMs - a.mtimeMs);
	const file = files[0];
	if (file === undefined) return { ok: false, why: `no pi session file for ${folder} under ${dir}` };
	return { ok: true, file: file.path };
}

/** The last `limit` messages of the pi coding agent's newest session for `folder`, or why there are none. */
export async function readTranscript(
	env: ExecutionEnv,
	folder: string,
	limit: number,
	context: Context,
): Promise<{ ok: true; file: string; messages: TranscriptMessage[] } | { ok: false; why: string }> {
	const newest = await newestSessionFile(env, folder, context);
	if (!newest.ok) return newest;
	const read = await env.readTextFile(newest.file, context);
	if (!read.ok) return { ok: false, why: `could not read ${newest.file}: ${read.error.message}` };
	return { ok: true, file: newest.file, messages: transcriptOf(read.value, limit) };
}

/** As `readTranscript`, refused with its words when there is none (the transcript tool's use). */
export async function transcriptMust(
	env: ExecutionEnv,
	folder: string,
	limit: number,
	context: Context,
): Promise<{ file: string; messages: TranscriptMessage[] }> {
	const got = await readTranscript(env, folder, limit, context);
	if (!got.ok) throw invalid("args", `review: ${got.why}`);
	return { file: got.file, messages: got.messages };
}
