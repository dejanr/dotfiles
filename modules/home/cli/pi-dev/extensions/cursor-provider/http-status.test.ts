import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http2";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, test } from "vitest";
import { setBridgeFactoryForTests, startProxy, stopProxy } from "./proxy.js";
import { endStream, postChat, scriptedBridge, serverFrame } from "./test-support.js";

async function bridgeExitFor(status: number): Promise<{ code: number | null; stderr: string }> {
  const server = createServer((_request, response) => {
    response.writeHead(status);
    response.end();
  });

  server.listen(0, "127.0.0.1");
  await once(server, "listening");

  const address = server.address();

  if (!address || typeof address === "string") {
    throw new Error("No listener");
  }

  const child = spawn(process.execPath, [fileURLToPath(new URL("./h2-bridge.mjs", import.meta.url))], {
    stdio: ["pipe", "pipe", "pipe"],
  });
  const config = Buffer.from(JSON.stringify({ accessToken: "synthetic", url: `http://127.0.0.1:${address.port}` }));
  const prefix = Buffer.alloc(4);
  let stderr = "";

  prefix.writeUInt32BE(config.length);
  child.stdout.resume();
  child.stderr.on("data", (chunk: Buffer) => {
    stderr += chunk.toString();
  });
  child.stdin.write(Buffer.concat([prefix, config]));

  try {
    const [code] = await once(child, "close");

    return { code: typeof code === "number" ? code : null, stderr };
  } finally {
    server.close();
  }
}

describe("h2-bridge exit status", () => {
  test("exits cleanly when Cursor answers 200", async () => {
    expect((await bridgeExitFor(200)).code).toBe(0);
  });

  test.each([401, 403, 429, 503])("exits non-zero when Cursor answers %i", async (status) => {
    const { code, stderr } = await bridgeExitFor(status);

    expect(code).toBe(1);
    expect(stderr).toContain(`"status":${status}`);
  });
});

describe("proxy handling of HTTP-level Cursor failures", () => {
  afterEach(() => {
    stopProxy();
    setBridgeFactoryForTests();
  });

  // Bridge crashes are only replayed once a checkpoint exists, so fail the second turn.
  test.each([
    { status: 401, attempts: 1, message: /login cursor/ },
    { status: 403, attempts: 1, message: /login cursor/ },
    { status: 429, attempts: 1, message: /rate limited/ },
    { status: 503, attempts: 3, message: /server error \(503\)/ },
  ])("HTTP $status is reported after $attempts attempt(s)", async ({ status, attempts, message }) => {
    let started = 0;

    setBridgeFactoryForTests(() => {
      started += 1;

      if (started === 1) {
        return scriptedBridge({
          onMessage: (request, { send }) => {
            if (request.message.case !== "runRequest" || !request.message.value.conversationState) {
              return;
            }

            send(serverFrame({ case: "conversationCheckpointUpdate", value: request.message.value.conversationState }));
            send(endStream());
          },
        });
      }

      return scriptedBridge({
        exitCode: 1,
        stderr: { responseHeaders: { status, grpcStatus: null } },
        onOpen: ({ close }) => close(),
      });
    });

    const port = await startProxy(async () => "synthetic-token");
    const sessionId = `http-${status}`;

    await postChat({ port, sessionId, messages: [{ role: "user", content: "first" }] });
    started = 1;

    const { body } = await postChat({
      port,
      sessionId,
      messages: [
        { role: "user", content: "first" },
        { role: "assistant", content: "ok" },
        { role: "user", content: "second" },
      ],
    });

    expect(started - 1).toBe(attempts);
    expect(body).toContain('"bridge_terminated"');
    expect(body).toMatch(message);
    expect(body).not.toContain('"finish_reason":"stop"');
  });
});
