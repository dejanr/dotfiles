import assert from "node:assert/strict";
import { test } from "node:test";
import { getProxyAuthToken, resolveCursorClientVersion, setBridgeFactoryForTests, startProxy, stopProxy, type BridgeFactory } from "./proxy.js";

test("a stalled bridge ends the turn with a retryable error instead of an empty stop", async () => {
  process.env.PI_CURSOR_BRIDGE_STALL_TIMEOUT_MS = "200";
  let cancelled = false;
  setBridgeFactoryForTests((): ReturnType<BridgeFactory> => {
    let alive = true;
    let onClose: ((code: number) => void) | undefined;
    // Cursor's bridge exits cleanly after a cancel, which is what hid the stall.
    const close = () => {
      if (!alive) return;
      alive = false;
      cancelled = true;
      queueMicrotask(() => onClose?.(0));
    };
    return {
      get alive() { return alive; },
      proc: { kill: () => { close(); return true; } },
      end: close,
      unref: () => {},
      getStderr: () => ({}),
      onClose: (callback) => { onClose = callback; },
      write: () => {},
      onData: () => {},
    };
  });
  try {
    const port = await startProxy(async () => "synthetic-token");
    const response = await fetch(`http://127.0.0.1:${port}/v1/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${getProxyAuthToken()}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "grok-4.7-high",
        stream: true,
        pi_session_id: "stall-fixture",
        messages: [{ role: "user", content: "hello" }],
      }),
      signal: AbortSignal.timeout(5000),
    });
    const body = await response.text();
    assert.ok(body.includes('"code":"bridge_stalled"'), body);
    assert.match(body, /stream was interrupted/);
    assert.equal(body.includes('"finish_reason":"stop"'), false, body);
    assert.ok(cancelled, "The stalled bridge must be cancelled");
  } finally {
    delete process.env.PI_CURSOR_BRIDGE_STALL_TIMEOUT_MS;
    stopProxy();
    setBridgeFactoryForTests();
  }
});

test("the bridge identifies as a current Cursor CLI unless overridden", () => {
  assert.equal(resolveCursorClientVersion({}), "cli-2026.12.10-bbb5732");
  assert.equal(resolveCursorClientVersion({ PI_CURSOR_CLIENT_VERSION: " cli-2099.01.01-test " }), "cli-2099.01.01-test");
  assert.equal(resolveCursorClientVersion({ PI_CURSOR_CLIENT_VERSION: "  " }), "cli-2026.12.10-bbb5732");
});
