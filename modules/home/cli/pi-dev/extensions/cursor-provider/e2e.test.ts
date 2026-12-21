/**
 * End to end through every real layer except Cursor itself:
 * pi-ai OpenAI client -> extension -> proxy -> h2-bridge subprocess -> HTTP/2 Cursor double.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AssistantMessage, Context, Model, Tool } from "@earendil-works/pi-ai";
import { streamSimple } from "@earendil-works/pi-ai/api/openai-completions";
import { normalizeContext } from "@earendil-works/pi-ai/utils/transcript";
import type { ExtensionAPI, ProviderConfig } from "@earendil-works/pi-coding-agent";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { isCancelAction, startFakeCursor, type CursorBehaviour, type FakeCursor } from "./fake-cursor.js";

const ACCESS_TOKEN = "synthetic-cursor-access-token";
const home = mkdtempSync(join(tmpdir(), "cursor-e2e-home-"));

// The model cache path is fixed at import time.
process.env.HOME = home;

const { default: extension } = await import("./index.js");
const { cleanupAllSessionState, getProxyAuthToken } = await import("./proxy.js");

type Hook = (event: unknown, ctx: unknown) => unknown;

type Host = {
  providers: ProviderConfig[];
  hooks: Map<string, Hook[]>;
  apiKey: string;
  shutdown: () => Promise<void>;
};

const echoProbe: Tool = {
  name: "echo_probe",
  description: "Returns the fixed synthetic probe result.",
  parameters: {
    type: "object",
    properties: { value: { type: "string" } },
    required: ["value"],
    additionalProperties: false,
  },
};

async function loadExtension(accessToken = ACCESS_TOKEN): Promise<Host> {
  const providers: ProviderConfig[] = [];
  const hooks = new Map<string, Hook[]>();
  const api = {
    on: (event: string, hook: Hook) => {
      hooks.set(event, [...(hooks.get(event) ?? []), hook]);
    },
    registerProvider: (name: string, config: ProviderConfig) => {
      expect(name).toBe("cursor");
      providers.push(config);
    },
  };

  // The extension only touches on/registerProvider; pi-cli-e2e.ts covers the real host.
  await extension(api as unknown as ExtensionAPI);

  const oauth = providers[0]?.oauth;

  if (!oauth) {
    throw new Error("Extension did not register an OAuth provider");
  }

  const apiKey = await oauth.getApiKey({ access: accessToken, refresh: "synthetic-refresh", expires: Date.now() + 3_600_000 });

  return {
    providers,
    hooks,
    apiKey,
    shutdown: async () => {
      for (const hook of hooks.get("session_shutdown") ?? []) {
        await hook({}, { sessionManager: { getSessionId: () => "e2e-session" } });
      }
    },
  };
}

function cursorModel(host: Host, id: string): Model<"openai-completions"> {
  const config = host.providers.at(-1);
  const definition = config?.models?.find((model) => model.id === id);

  if (!config?.baseUrl || !definition || (definition.type !== undefined && definition.type !== "chat")) {
    throw new Error(`Chat model is not registered: ${id}`);
  }

  return {
    id: definition.id,
    name: definition.name,
    api: "openai-completions",
    provider: "cursor",
    baseUrl: config.baseUrl,
    reasoning: definition.reasoning,
    thinkingLevelMap: definition.thinkingLevelMap,
    input: definition.input,
    cost: definition.cost,
    contextWindow: definition.contextWindow,
    maxTokens: definition.maxTokens,
    compat: definition.compat,
  };
}

async function complete({
  host,
  context,
  sessionId,
  modelId = "grok-4.7",
}: {
  host: Host;
  context: Context;
  sessionId: string;
  modelId?: string;
}): Promise<AssistantMessage> {
  const model = cursorModel(host, modelId);
  const stream = streamSimple(model, normalizeContext(context), {
    apiKey: host.apiKey,
    reasoning: "low",
    maxTokens: 512,
    signal: AbortSignal.timeout(10_000),
    onPayload: (payload) => {
      let next = payload;

      for (const hook of host.hooks.get("before_provider_request") ?? []) {
        next = hook({ payload: next }, { model, sessionManager: { getSessionId: () => sessionId } }) ?? next;
      }

      return next;
    },
  });

  for await (const _event of stream) {
    // Drain events so the final message resolves.
  }

  return stream.result();
}

function textOf(message: AssistantMessage): string {
  return message.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join("");
}

function userContext(text: string, tools?: Tool[]): Context {
  return {
    systemPrompt: "Synthetic end-to-end test.",
    messages: [{ role: "user", content: text, timestamp: Date.now() }],
    ...(tools && { tools }),
  };
}

describe("Cursor provider end to end", () => {
  let cursor: FakeCursor;
  let host: Host | undefined;
  let behaviour: CursorBehaviour;

  beforeAll(async () => {
    cursor = await startFakeCursor({
      accessToken: ACCESS_TOKEN,
      models: [
        { id: "fake-discovered-model", name: "Discovered Model", reasoning: false },
        { id: "cursor-grok-4.6-high", name: "Grok 4.6", reasoning: true },
        { id: "claude-opus-5-5-medium", name: "Claude Opus 5.5 1M", reasoning: false },
        { id: "claude-opus-5-5-high", name: "Claude Opus 5.5 1M High", reasoning: false },
        { id: "claude-opus-5-5-xhigh", name: "Claude Opus 5.5 1M Extra High", reasoning: false },
      ],
      behaviour: (turn) => behaviour(turn),
    });
  });

  beforeEach(() => {
    vi.stubEnv("PI_CURSOR_API_URL", cursor.url);
    vi.stubEnv("PI_CURSOR_PROVIDER_DEBUG", "0");
    cursor.runs.length = 0;
    cursor.unauthorized.length = 0;
    cursor.failures.length = 0;
  });

  afterEach(async () => {
    await host?.shutdown();
    host = undefined;
    cleanupAllSessionState();
    vi.unstubAllEnvs();
  });

  afterAll(async () => {
    await cursor.close();
    rmSync(home, { recursive: true, force: true });
  });

  test("streams thinking and text from Cursor through the real bridge", async () => {
    behaviour = async (turn) => {
      expect(turn.userText).toBe("Say hello");
      turn.thinking("Considering a greeting");
      turn.text("Hello ");
      turn.text("from Cursor");
      turn.end();
    };
    host = await loadExtension();

    const message = await complete({ host, context: userContext("Say hello"), sessionId: "e2e-text" });

    expect(cursor.failures).toEqual([]);
    expect(message.stopReason, message.errorMessage).toBe("stop");
    expect(textOf(message)).toBe("Hello from Cursor");
    expect(message.content).toContainEqual(expect.objectContaining({ type: "thinking", thinking: "Considering a greeting" }));
  });

  test("sends Cursor the OAuth token, CLI identity and the effort-specific model", async () => {
    behaviour = async (turn) => {
      turn.text("ok");
      turn.end();
    };
    host = await loadExtension();

    await complete({ host, context: userContext("identify"), sessionId: "e2e-headers" });

    const [run] = cursor.runs;

    expect(run?.headers.authorization).toBe(`Bearer ${ACCESS_TOKEN}`);
    expect(run?.headers["x-cursor-client-type"]).toBe("cli");
    expect(run?.headers["x-cursor-client-version"]).toBe("cli-2026.12.10-bbb5732");
    expect(run?.headers["content-type"]).toBe("application/connect+proto");
    expect(run?.request.modelDetails?.modelId).toBe("grok-4.7-low");
    expect(host.apiKey, "Pi must only ever see the local proxy credential").toBe(getProxyAuthToken());
    expect(host.apiKey).not.toBe(ACCESS_TOKEN);
  });

  test("registers only the selected models Cursor discovers, plus Grok 4.7", async () => {
    host = await loadExtension();

    await vi.waitFor(() => {
      expect(host?.providers.length).toBeGreaterThan(1);
    });

    const ids = host.providers.at(-1)?.models?.map(({ id }) => id) ?? [];

    expect(cursor.modelRequests.at(-1)?.authorization).toBe(`Bearer ${ACCESS_TOKEN}`);
    expect(ids.toSorted()).toEqual(["claude-opus-5-5", "grok-4.7"]);
    expect(cursorModel(host, "claude-opus-5-5").thinkingLevelMap).toMatchObject({ medium: "medium", high: "high", xhigh: "high" });
  });

  test("registers the context window Cursor advertises in the model name", async () => {
    host = await loadExtension();

    await vi.waitFor(() => {
      expect(host?.providers.length).toBeGreaterThan(1);
    });

    expect(cursorModel(host, "claude-opus-5-5").contextWindow).toBe(1_000_000);
    expect(cursorModel(host, "grok-4.7").contextWindow).toBe(256_000);
  });

  test("scales usage when Cursor enforces a smaller window than its name advertises", async () => {
    behaviour = async (turn) => {
      turn.text("ok");
      turn.checkpoint({ usedTokens: 50_000, maxTokens: 200_000 });
      turn.end();
    };
    host = await loadExtension();

    await vi.waitFor(() => {
      expect(host?.providers.length).toBeGreaterThan(1);
    });

    const message = await complete({
      host,
      context: userContext("how big"),
      sessionId: "e2e-window",
      modelId: "claude-opus-5-5",
    });

    expect(message.stopReason, message.errorMessage).toBe("stop");
    expect(cursor.runs[0]?.request.modelDetails?.modelId).toBe("claude-opus-5-5-medium");
    expect(message.usage.totalTokens, "a quarter of Cursor's window is a quarter of Pi's").toBe(250_000);
  });

  test("round-trips a pi tool call over a single Cursor stream", async () => {
    behaviour = async (turn) => {
      const context = await turn.requestContext();
      const tool = context.tools.find(({ name }) => name === "echo_probe");

      expect(tool?.providerIdentifier).toBe("pi");
      expect(tool?.description).toBe(echoProbe.description);

      const result = await turn.callTool({ name: "echo_probe", args: { value: "probe" } });

      turn.text(`tool said ${result.text}`);
      turn.end();
    };
    host = await loadExtension();
    const context = userContext("Call echo_probe", [echoProbe]);

    const first = await complete({ host, context, sessionId: "e2e-tool" });
    const [call] = first.content.filter((block) => block.type === "toolCall");

    expect(first.stopReason, first.errorMessage).toBe("toolUse");
    expect(call).toMatchObject({ name: "echo_probe", arguments: { value: "probe" } });

    if (call?.type !== "toolCall") {
      throw new Error("Expected a tool call");
    }

    context.messages.push(first, {
      role: "toolResult",
      toolCallId: call.id,
      toolName: call.name,
      content: [{ type: "text", text: "PROBE_RESULT" }],
      isError: false,
      timestamp: Date.now(),
    });

    const second = await complete({ host, context, sessionId: "e2e-tool" });

    expect(cursor.failures).toEqual([]);
    expect(second.stopReason, second.errorMessage).toBe("stop");
    expect(textOf(second)).toBe("tool said PROBE_RESULT");
    expect(cursor.runs, "The tool result must resume the open Cursor stream").toHaveLength(1);
  });

  test("returns tool-result images to Cursor on the open stream", async () => {
    const png = Buffer.from("synthetic png bytes");

    behaviour = async (turn) => {
      await turn.requestContext();

      const result = await turn.callTool({ name: "echo_probe", args: { value: "screenshot" } });
      const [image] = result.images;

      turn.text(`${result.text} + ${result.images.length} ${image?.mimeType} ${Buffer.from(image?.data ?? []).toString()}`);
      turn.end();
    };
    host = await loadExtension();
    const context = userContext("Take a screenshot", [echoProbe]);

    const first = await complete({ host, context, sessionId: "e2e-tool-image" });
    const [call] = first.content.filter((block) => block.type === "toolCall");

    if (call?.type !== "toolCall") {
      throw new Error("Expected a tool call");
    }

    context.messages.push(first, {
      role: "toolResult",
      toolCallId: call.id,
      toolName: call.name,
      content: [{ type: "image", mimeType: "image/png", data: png.toString("base64") }],
      isError: false,
      timestamp: Date.now(),
    });

    const second = await complete({ host, context, sessionId: "e2e-tool-image" });

    expect(cursor.failures).toEqual([]);
    expect(second.stopReason, second.errorMessage).toBe("stop");
    expect(textOf(second)).toBe("(see attached image) + 1 image/png synthetic png bytes");
    expect(cursor.runs, "pi's follow-up image message must not start a new Cursor run").toHaveLength(1);
  });

  test("rejects AskQuestion so Cursor continues instead of waiting for a UI", async () => {
    behaviour = async (turn) => {
      const response = await turn.askQuestion();

      expect(response.result.case).toBe("askQuestionInteractionResponse");
      expect(response.result.case === "askQuestionInteractionResponse" && response.result.value.result?.result.case).toBe("rejected");
      turn.text("asked in text instead");
      turn.end();
    };
    host = await loadExtension();

    const message = await complete({ host, context: userContext("Which option?"), sessionId: "e2e-ask" });

    expect(cursor.failures).toEqual([]);
    expect(message.stopReason, message.errorMessage).toBe("stop");
    expect(textOf(message)).toBe("asked in text instead");
  });

  test("reports non-retryable Cursor errors to pi as an error stop", async () => {
    behaviour = async (turn) => {
      turn.end({ code: "resource_exhausted", message: "Synthetic usage limit reached" });
    };
    host = await loadExtension();

    const message = await complete({ host, context: userContext("over quota"), sessionId: "e2e-error" });

    expect(message.stopReason).toBe("error");
    expect(message.errorMessage).toContain("Synthetic usage limit reached");
    expect(cursor.runs).toHaveLength(1);
  });

  test("retries transient Cursor errors on a fresh stream", async () => {
    let attempts = 0;

    behaviour = async (turn) => {
      attempts += 1;

      if (attempts === 1) {
        turn.end({ code: "unavailable", message: "Synthetic blip" });

        return;
      }

      turn.text("recovered");
      turn.end();
    };
    host = await loadExtension();

    const message = await complete({ host, context: userContext("flaky"), sessionId: "e2e-retry" });

    expect(message.stopReason, message.errorMessage).toBe("stop");
    expect(textOf(message)).toBe("recovered");
    expect(cursor.runs).toHaveLength(2);
  });

  test("tells the user to log in again when Cursor rejects the token", async () => {
    behaviour = async () => {
      throw new Error("An unauthorised request must not reach the model");
    };
    host = await loadExtension("expired-cursor-token");

    const message = await complete({ host, context: userContext("hello"), sessionId: "e2e-auth" });

    expect(message.stopReason).toBe("error");
    expect(message.errorMessage).toMatch(/login cursor/);
    expect(cursor.runs).toHaveLength(0);
    expect(
      cursor.unauthorized.filter((headers) => headers[":path"] === "/agent.v1.AgentService/Run"),
      "A rejected token must not be replayed",
    ).toHaveLength(1);
  });

  test("turns a Cursor stream that goes silent into a retryable error", async () => {
    vi.stubEnv("PI_CURSOR_BRIDGE_STALL_TIMEOUT_MS", "300");

    behaviour = async (turn) => {
      turn.text("partial");
      await turn.closed;
    };
    host = await loadExtension();

    const message = await complete({ host, context: userContext("stall"), sessionId: "e2e-stall" });

    expect(message.stopReason).toBe("error");
    expect(message.errorMessage).toMatch(/interrupted/);
    expect(textOf(message)).toBe("partial");
    await vi.waitFor(() => {
      expect(cursor.runs[0]?.received.some(isCancelAction), "The stalled Cursor run must be cancelled").toBe(true);
    });
  });
});
