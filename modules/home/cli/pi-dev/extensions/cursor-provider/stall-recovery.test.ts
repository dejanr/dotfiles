import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { getProxyAuthToken, setBridgeFactoryForTests, startProxy, stopProxy } from "./proxy.js";
import { endStream, postChat, scriptedBridge, textFrame, type FakeBridge } from "./test-support.js";

const STALL_MS = 200;

function captureBridges(create: () => FakeBridge): FakeBridge[] {
  const bridges: FakeBridge[] = [];

  setBridgeFactoryForTests(() => {
    const bridge = create();
    bridges.push(bridge);

    return bridge;
  });

  return bridges;
}

async function chat(port: number) {
  return postChat({ port, sessionId: "stall-fixture", messages: [{ role: "user", content: "hello" }] });
}

describe("stalled Cursor streams", () => {
  beforeEach(() => {
    vi.stubEnv("PI_CURSOR_BRIDGE_STALL_TIMEOUT_MS", String(STALL_MS));
  });

  afterEach(() => {
    stopProxy();
    setBridgeFactoryForTests();
    vi.unstubAllEnvs();
  });

  test("a silent bridge ends the turn with a retryable error instead of an empty stop", async () => {
    const bridges = captureBridges(() => scriptedBridge());
    const port = await startProxy(async () => "synthetic-token");

    const { body } = await chat(port);

    expect(body).toContain('"code":"bridge_stalled"');
    expect(body).toMatch(/stream was interrupted/);
    expect(body).not.toContain('"finish_reason":"stop"');
    expect(bridges).toHaveLength(1);
    expect(bridges[0]?.alive, "The stalled bridge must be cancelled").toBe(false);
  });

  test("text streamed before the stall still reaches Pi ahead of the error", async () => {
    captureBridges(() => scriptedBridge({ onOpen: ({ send }) => send(textFrame("partial answer")) }));
    const port = await startProxy(async () => "synthetic-token");

    const { body } = await chat(port);

    expect(body.indexOf("partial answer")).toBeGreaterThan(-1);
    expect(body.indexOf("partial answer")).toBeLessThan(body.indexOf("bridge_stalled"));
  });

  test("steady traffic keeps resetting the stall timer", async () => {
    const chunks = ["one ", "two ", "three ", "four ", "five"];

    captureBridges(() => scriptedBridge({
      onOpen: ({ send }) => {
        chunks.forEach((chunk, index) => {
          setTimeout(() => send(textFrame(chunk)), (index + 1) * (STALL_MS / 2));
        });
        setTimeout(() => send(endStream()), (chunks.length + 1) * (STALL_MS / 2));
      },
    }));
    const port = await startProxy(async () => "synthetic-token");

    const { body } = await chat(port);

    expect(body).not.toContain("bridge_stalled");
    expect(body).toContain('"finish_reason":"stop"');

    for (const chunk of chunks) {
      expect(body).toContain(JSON.stringify(chunk).slice(1, -1));
    }
  });

  test("response headers reach Pi before Cursor sends anything", async () => {
    vi.stubEnv("PI_CURSOR_BRIDGE_STALL_TIMEOUT_MS", "5000");
    captureBridges(() => scriptedBridge());
    const port = await startProxy(async () => "synthetic-token");
    const controller = new AbortController();
    const started = performance.now();

    const response = await fetch(`http://127.0.0.1:${port}/v1/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${getProxyAuthToken()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "grok-4.7-high", stream: true, messages: [{ role: "user", content: "hello" }] }),
      signal: controller.signal,
    });
    const elapsed = performance.now() - started;

    controller.abort();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/event-stream");
    expect(elapsed, "Pi's request timeout only clears once headers arrive").toBeLessThan(1000);
  });
});
