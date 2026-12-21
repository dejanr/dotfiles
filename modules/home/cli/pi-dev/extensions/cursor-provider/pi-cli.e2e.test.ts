/**
 * The real pi binary with the built extension (dist/ + h2-bridge.mjs) against the Cursor double.
 *
 * PI_E2E_BIN=$(command -v pi) pnpm run build && pnpm vitest run pi-cli.e2e
 * PI_E2E_LIVE=1 additionally runs against real Cursor with your own pi login.
 */
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { startFakeCursor, type FakeCursor } from "./fake-cursor.js";

type PiRun = { code: number | null; events: PiEvent[]; stderr: string };

type PiMessage = {
  role: string;
  toolName?: string;
  stopReason?: string;
  errorMessage?: string;
  content: Array<{ type: string; text?: string }> | string;
};

type PiEvent = { type: string; message?: PiMessage };

const piBin = process.env.PI_E2E_BIN;
const live = process.env.PI_E2E_LIVE === "1";
const extensionDir = fileURLToPath(new URL(".", import.meta.url));
const ACCESS_TOKEN = "synthetic-cursor-access-token";

function parseEvents(stdout: string): PiEvent[] {
  return stdout.split("\n").flatMap((line) => {
    if (!line.startsWith("{")) {
      return [];
    }

    const parsed: unknown = JSON.parse(line);

    return typeof parsed === "object" && parsed !== null && "type" in parsed ? [parsed as PiEvent] : [];
  });
}

function textOf(message: PiMessage | undefined): string {
  if (!message) {
    return "";
  }

  if (typeof message.content === "string") {
    return message.content;
  }

  return message.content.flatMap(({ type, text }) => (type === "text" && text ? [text] : [])).join("");
}

function finishedMessages(run: PiRun): PiMessage[] {
  return run.events.flatMap(({ type, message }) => (type === "message_end" && message ? [message] : []));
}

async function runPi({ args, env }: { args: string[]; env: NodeJS.ProcessEnv }): Promise<PiRun> {
  if (!piBin) {
    throw new Error("PI_E2E_BIN is not set");
  }

  const child = spawn(piBin, args, { env, stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "";
  let stderr = "";

  child.stdout.on("data", (chunk: Buffer) => {
    stdout += chunk.toString();
  });
  child.stderr.on("data", (chunk: Buffer) => {
    stderr += chunk.toString();
  });

  const code = await new Promise<number | null>((resolve, reject) => {
    child.on("error", reject);
    child.on("close", resolve);
  });

  return { code, events: parseEvents(stdout), stderr };
}

function piArgs(prompt: string): string[] {
  return [
    "--mode", "json",
    "--print",
    "--no-session",
    "--no-extensions",
    "--extension", extensionDir,
    "--no-skills",
    "--no-prompt-templates",
    "--no-themes",
    "--no-context-files",
    "--tools", "read",
    "--model", "cursor/grok-4.7",
    "--thinking", "low",
    prompt,
  ];
}

describe.skipIf(!piBin)("pi CLI with the built Cursor provider", () => {
  const root = mkdtempSync(join(tmpdir(), "cursor-pi-cli-"));
  const agentDir = join(root, "agent");
  const marker = `CURSOR_E2E_${randomUUID().slice(0, 8)}`;
  const fixture = join(root, "fixture.txt");
  let cursor: FakeCursor;

  beforeAll(async () => {
    expect(existsSync(join(extensionDir, "dist/index.js")), "Run `pnpm run build` first").toBe(true);

    mkdirSync(agentDir, { recursive: true });
    writeFileSync(fixture, `The marker is ${marker}\n`);
    writeFileSync(join(agentDir, "auth.json"), JSON.stringify({
      cursor: { type: "oauth", access: ACCESS_TOKEN, refresh: "synthetic-refresh", expires: Date.now() + 3_600_000 },
    }));

    cursor = await startFakeCursor({
      accessToken: ACCESS_TOKEN,
      models: [{ id: "grok-4.7-low", name: "Grok 4.7", reasoning: true }],
      behaviour: async (turn) => {
        const context = await turn.requestContext();

        expect(context.tools.map(({ name }) => name)).toContain("read");
        expect(turn.modelId).toBe("grok-4.7-low");

        const result = await turn.callTool({ name: "read", args: { path: fixture } });

        expect(result.text).toContain(marker);
        turn.thinking("The file contains the marker.");
        turn.text(`E2E_OK ${marker}`);
        turn.end();
      },
    });
  });

  afterAll(async () => {
    await cursor?.close();
    rmSync(root, { recursive: true, force: true });
  });

  test("pi runs its real read tool through Cursor and prints the answer", async () => {
    const run = await runPi({
      args: piArgs(`Read ${fixture} and reply with the marker.`),
      env: {
        ...process.env,
        HOME: root,
        PI_CODING_AGENT_DIR: agentDir,
        PI_OFFLINE: "1",
        PI_CURSOR_API_URL: cursor.url,
        PI_CURSOR_PROVIDER_DEBUG: "0",
      },
    });
    const messages = finishedMessages(run);
    const toolResult = messages.find(({ role }) => role === "toolResult");
    const answer = messages.filter(({ role }) => role === "assistant").at(-1);

    expect(cursor.failures).toEqual([]);
    expect(run.code, run.stderr).toBe(0);
    expect(toolResult?.toolName).toBe("read");
    expect(textOf(toolResult)).toContain(marker);
    expect(answer?.stopReason, answer?.errorMessage).toBe("stop");
    expect(textOf(answer)).toBe(`E2E_OK ${marker}`);
    expect(cursor.runs, "The tool result must resume the same Cursor stream").toHaveLength(1);
    expect(run.stderr, "Diagnostics must not leak onto pi's terminal").not.toMatch(/cursor-provider/i);
  }, 60_000);

  test.runIf(live)("pi completes the same task against real Cursor", async () => {
    const run = await runPi({
      args: piArgs(`Use the read tool on ${fixture}, then reply with exactly the marker it contains.`),
      env: { ...process.env, PI_CURSOR_PROVIDER_DEBUG: "0" },
    });
    const messages = finishedMessages(run);
    const answer = messages.filter(({ role }) => role === "assistant").at(-1);

    expect(run.code, run.stderr).toBe(0);
    expect(messages.some(({ role, toolName }) => role === "toolResult" && toolName === "read")).toBe(true);
    expect(textOf(answer)).toContain(marker);
  }, 180_000);
});
