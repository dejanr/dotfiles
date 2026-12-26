// Running programs on the calling conversation's machine (`api.env`) and driving tmux: the shared helpers of the
// review tools (`tools.ts`) and the work tools (`work.ts`). No shell: every program is run by its argv.

import { type Context, invalid } from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/worker";

/** How long one command may run. */
const RUN_TIMEOUT_MS = 10_000;

/** The most of a command's output kept. */
const OUTPUT_MAX = 32 * 1024;

/** One command's answer. */
export type RunOutput = { readonly exitCode: number; readonly stdout: string; readonly stderr: string };

/** The conversation's environment, or a refusal when it works nowhere. */
export function envOf(api: { readonly env: ExecutionEnv | undefined }): ExecutionEnv {
	if (api.env === undefined) throw invalid("args", "review: this conversation works on no machine (no environment)");
	return api.env;
}

/** Runs `argv` on the environment's machine, no shell, the output kept to `OUTPUT_MAX`; errors say `name`. */
export async function run(
	env: ExecutionEnv,
	argv: readonly string[],
	name: string,
	context: Context,
): Promise<RunOutput> {
	let stdout = "";
	let stderr = "";
	const result = await env.exec(
		argv,
		{
			timeout: RUN_TIMEOUT_MS,
			env: { LC_ALL: "C" },
			onOutput: (text, _context, info) => {
				if (info.stream === "stderr") {
					if (stderr.length < OUTPUT_MAX) stderr += text;
					return;
				}
				if (stdout.length < OUTPUT_MAX) stdout += text;
			},
		},
		context,
	);
	if (!result.ok) {
		const words =
			result.error.code === "timeout"
				? `${name} took too long`
				: result.error.code === "spawn_error"
					? `${name} is not installed on this machine`
					: result.error.message;
		throw invalid("args", `${name}: ${words}`);
	}
	return { exitCode: result.value.exitCode, stdout, stderr };
}

/** Runs `tmux <args>` on the environment's machine. */
export function tmux(env: ExecutionEnv, args: readonly string[], context: Context): Promise<RunOutput> {
	return run(env, ["tmux", ...args], "tmux", context);
}

/** As `tmux`, answered as text, refused in the command's words unless it exits 0. */
export async function tmuxMust(
	env: ExecutionEnv,
	what: string,
	args: readonly string[],
	context: Context,
): Promise<string> {
	const out = await tmux(env, args, context);
	if (out.exitCode !== 0) throw invalid("args", `tmux ${what}: ${out.stderr.trim() || `exit ${out.exitCode}`}`);
	return out.stdout;
}

/** The tmux target (`session:window`) to act on: the window `window` names, else `pi`, else the session's active one. */
export async function targetOf(
	env: ExecutionEnv,
	session: string,
	window: string | undefined,
	context: Context,
): Promise<string> {
	if (window !== undefined) return `${session}:${window}`;
	const out = await tmux(
		env,
		["list-windows", "-t", session, "-F", "#{window_index}|#{window_name}|#{window_active}"],
		context,
	);
	if (out.exitCode !== 0) {
		throw invalid("args", `tmux: no session ${session}: ${out.stderr.trim() || `exit ${out.exitCode}`}`);
	}
	const rows = out.stdout
		.split("\n")
		.filter((line) => line.length > 0)
		.map((line) => line.split("|"));
	const pick = rows.find((row) => row[1] === "pi") ?? rows.find((row) => row[2] === "1") ?? rows[0];
	if (pick?.[0] === undefined) throw invalid("args", `tmux: session ${session} has no window`);
	return `${session}:${pick[0]}`;
}

/** What a tmux window shows: its screen and up to `lines` of history above it, trailing blank lines dropped. */
export async function capturePane(env: ExecutionEnv, target: string, lines: number, context: Context): Promise<string> {
	const args = ["capture-pane", "-p", "-J", "-t", target];
	if (lines > 0) args.push("-S", `-${lines}`);
	const text = await tmuxMust(env, `capture-pane ${target}`, args, context);
	return text.replace(/\s+$/, "");
}

/** Types `text` into a tmux window as a bracketed paste, then Enter when `submitted`; answers the target written. */
export async function sendText(
	env: ExecutionEnv,
	target: string,
	text: string,
	submitted: boolean,
	context: Context,
): Promise<void> {
	// The bracketed paste markers around the text: the pi CLI's editor receives it as one paste.
	const paste = `\u001b[200~${text}\u001b[201~`;
	await tmuxMust(env, `send-keys ${target}`, ["send-keys", "-l", "-t", target, "--", paste], context);
	if (submitted) await tmuxMust(env, `send-keys ${target}`, ["send-keys", "-t", target, "Enter"], context);
}

/** How often a wait looks at a pane. */
const POLL_MS = 250;

/** Resolves after `ms` milliseconds (`api.env` has no clock; Node's timer is the machine's own). */
export function sleep(ms: number, context: Context): Promise<void> {
	return new Promise((resolve, reject) => {
		const timer = setTimeout(resolve, ms);
		context.abortSignal?.addEventListener(
			"abort",
			() => {
				clearTimeout(timer);
				reject(context.abortSignal?.reason ?? new Error("aborted"));
			},
			{ once: true },
		);
	});
}

/** How long a screen must stay unchanged for `waitUntilQuiet` to call the program ready. */
const QUIET_MS = 700;

/** Polls `target` until its screen stops changing for `QUIET_MS` (the program up and waiting for input), or throws
 * after `timeoutMs`. */
export async function waitUntilQuiet(
	env: ExecutionEnv,
	target: string,
	timeoutMs: number,
	context: Context,
): Promise<string> {
	const started = Date.now();
	let last = "";
	let since = started;
	for (;;) {
		const text = await capturePane(env, target, 15, context);
		if (text.includes("Startup is still in progress")) {
			// pi is still loading its extensions: not ready, however quiet the screen is.
			last = text;
			since = Date.now();
		} else if (text !== last) {
			last = text;
			since = Date.now();
		} else if (Date.now() - since >= QUIET_MS) {
			return text;
		}
		if (Date.now() - started > timeoutMs) {
			throw invalid("args", `worker: ${target} did not settle within ${Math.round(timeoutMs / 1000)}s`);
		}
		await sleep(POLL_MS, context);
	}
}
