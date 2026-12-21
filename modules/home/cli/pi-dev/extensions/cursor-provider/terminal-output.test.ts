import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { setBridgeFactoryForTests, startProxy, stopProxy } from "./proxy.js";
import { endStream, postChat, scriptedBridge, type CursorError, type FakeBridge } from "./test-support.js";

const providerError = "Unable to reach the model provider";

type Scenario = {
  name: string;
  stream: boolean;
  debug: "off" | "file" | "unwritable";
  attempts: number;
  bridge: (attempt: number) => FakeBridge;
  outcome: "stop" | "upstream_error" | "bridge_terminated";
};

function endsWith(error: (attempt: number) => CursorError | undefined) {
  return (attempt: number) => scriptedBridge({ onOpen: ({ send }) => send(endStream(error(attempt))) });
}

const unavailable = { code: "unavailable", message: providerError };
const scenarios: Scenario[] = [
  {
    name: "retry succeeds",
    stream: true,
    debug: "off",
    attempts: 2,
    bridge: endsWith((attempt) => (attempt === 1 ? unavailable : undefined)),
    outcome: "stop",
  },
  {
    name: "retries are exhausted",
    stream: true,
    debug: "off",
    attempts: 3,
    bridge: endsWith(() => unavailable),
    outcome: "upstream_error",
  },
  {
    name: "error is not retryable",
    stream: true,
    debug: "off",
    attempts: 1,
    bridge: endsWith(() => ({ code: "permission_denied", message: providerError })),
    outcome: "upstream_error",
  },
  {
    name: "bridge process fails",
    stream: true,
    debug: "off",
    attempts: 1,
    bridge: () => scriptedBridge({ exitCode: 1, onOpen: ({ close }) => close() }),
    outcome: "bridge_terminated",
  },
  {
    name: "non-streaming request fails",
    stream: false,
    debug: "off",
    attempts: 1,
    bridge: endsWith(() => unavailable),
    outcome: "upstream_error",
  },
  {
    name: "debug log is enabled",
    stream: true,
    debug: "file",
    attempts: 2,
    bridge: endsWith((attempt) => (attempt === 1 ? unavailable : undefined)),
    outcome: "stop",
  },
  {
    name: "debug log path is unwritable",
    stream: true,
    debug: "unwritable",
    attempts: 2,
    bridge: endsWith((attempt) => (attempt === 1 ? unavailable : undefined)),
    outcome: "stop",
  },
];

describe("provider diagnostics never write over Pi's terminal", () => {
  let directory: string;

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), "cursor-terminal-test-"));
  });

  afterEach(() => {
    stopProxy();
    setBridgeFactoryForTests();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    rmSync(directory, { recursive: true, force: true });
  });

  test.each(scenarios)("$name", async (scenario) => {
    const debugFile = join(directory, "debug.log");
    const stderr: string[] = [];
    let attempts = 0;

    vi.stubEnv("PI_CURSOR_PROVIDER_DEBUG", scenario.debug === "off" ? "0" : "1");
    vi.stubEnv("PI_CURSOR_PROVIDER_DEBUG_FILE", scenario.debug === "unwritable" ? directory : debugFile);
    vi.spyOn(process.stderr, "write").mockImplementation((chunk: unknown) => {
      stderr.push(String(chunk));

      return true;
    });
    setBridgeFactoryForTests(() => scenario.bridge(++attempts));

    const port = await startProxy(async () => "synthetic-token");
    const { body } = await postChat({
      port,
      stream: scenario.stream,
      messages: [{ role: "user", content: "synthetic test" }],
    });

    expect(attempts).toBe(scenario.attempts);
    expect(stderr, "Raw stderr bypasses Pi's renderer and overlaps the spinner/editor").toEqual([]);

    if (scenario.outcome === "stop") {
      expect(body).toContain('"finish_reason":"stop"');
      expect(body).not.toContain('"error"');
    } else {
      expect(body).toContain(`"${scenario.outcome}"`);
    }

    if (scenario.outcome === "upstream_error") {
      expect(body, "Terminal failures must still reach Pi through the response").toContain(providerError);
    }

    if (scenario.debug === "file") {
      const log = readFileSync(debugFile, "utf8");

      expect(log).toContain('"stream.retry"');
      expect(log).toContain(providerError);
      expect(log).not.toContain("synthetic-token");
    }
  });
});
