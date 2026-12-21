import { EventEmitter } from "node:events";
import type { IncomingMessage, ServerResponse } from "node:http";
import { create, fromBinary, toBinary } from "@bufbuild/protobuf";
import { BinaryReader, BinaryWriter, WireType } from "@bufbuild/protobuf/wire";
import { ValueSchema } from "@bufbuild/protobuf/wkt";
import { afterEach, describe, expect, test } from "vitest";
import { encodeMcpStateResponse } from "./mcp-state.js";
import {
  AgentClientMessageSchema,
  ExecServerMessageSchema,
  McpArgsSchema,
  McpToolDefinitionSchema,
  ReadArgsSchema,
  type ExecClientMessage,
  type ExecServerMessage,
  type McpToolDefinition,
} from "./proto/agent_pb.js";
import { __testInternals, stopProxy, writeSSEStreamForTests } from "./proxy.js";
import { decodeClientFrame, serverFrame, type FakeBridge } from "./test-support.js";

type WireField = { number: number; value: Uint8Array | number };

type McpServerState = { identifier: string; name: string; status: string; tools: McpToolDefinition[] };

const piTools = [
  create(McpToolDefinitionSchema, { name: "read", toolName: "read", providerIdentifier: "pi" }),
  create(McpToolDefinitionSchema, { name: "bash", toolName: "bash", providerIdentifier: "pi" }),
];
const otherTools = [
  create(McpToolDefinitionSchema, { name: "search", toolName: "search", providerIdentifier: "other" }),
];
const tools = [...piTools, ...otherTools];

function wireFields(bytes: Uint8Array): WireField[] {
  const reader = new BinaryReader(bytes);
  const fields: WireField[] = [];

  while (reader.pos < reader.len) {
    const [number, wireType] = reader.tag();

    if (wireType === WireType.LengthDelimited) {
      fields.push({ number, value: reader.bytes() });
    } else if (wireType === WireType.Varint) {
      fields.push({ number, value: reader.uint32() });
    } else {
      reader.skip(wireType);
    }
  }

  return fields;
}

function messageFields(bytes: Uint8Array, number: number): Uint8Array[] {
  return wireFields(bytes).flatMap((field) =>
    field.number === number && field.value instanceof Uint8Array ? [field.value] : [],
  );
}

function messageField(bytes: Uint8Array, number: number): Uint8Array {
  const [field] = messageFields(bytes, number);

  if (!field) {
    throw new Error(`Missing message field ${number}`);
  }

  return field;
}

function text(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes);
}

function stateRequest({
  identifiers,
  kickOnly = false,
  id = 7,
}: {
  identifiers: string[];
  kickOnly?: boolean;
  id?: number;
}): ExecServerMessage {
  const args = new BinaryWriter();

  for (const identifier of identifiers) {
    args.tag(1, WireType.LengthDelimited).string(identifier);
  }

  if (kickOnly) {
    args.tag(2, WireType.Varint).bool(true);
  }

  const exec = create(ExecServerMessageSchema, { id, execId: "state-fixture" });
  exec.$unknown = [
    { no: 36, wireType: WireType.LengthDelimited, data: new BinaryWriter().bytes(args.finish()).finish() },
    { no: 55, wireType: WireType.Varint, data: new Uint8Array([0]) },
  ];

  return exec;
}

function execReply(bytes: Uint8Array | undefined): ExecClientMessage {
  if (!bytes) {
    throw new Error("No reply was encoded");
  }

  const response = fromBinary(AgentClientMessageSchema, bytes);

  if (response.message.case !== "execClientMessage") {
    throw new Error(`Expected execClientMessage, got ${response.message.case}`);
  }

  return response.message.value;
}

function decodeState(exec: ExecClientMessage): McpServerState[] {
  const state = exec.$unknown?.find(({ no }) => no === 36);

  if (!state) {
    throw new Error("Reply is missing the MCP state field");
  }

  const success = messageField(new BinaryReader(state.data).bytes(), 1);

  return messageFields(success, 1).map((server) => ({
    identifier: text(messageField(server, 1)),
    name: text(messageField(server, 2)),
    status: text(messageField(server, 7)),
    tools: messageFields(server, 5).map((tool) => fromBinary(McpToolDefinitionSchema, tool)),
  }));
}

describe("encodeMcpStateResponse", () => {
  test.each([
    { identifiers: ["pi"], kickOnly: false, expected: { pi: piTools } },
    { identifiers: [], kickOnly: false, expected: { pi: piTools, other: otherTools } },
    { identifiers: ["missing"], kickOnly: false, expected: {} },
    { identifiers: ["pi", "other"], kickOnly: false, expected: { pi: piTools, other: otherTools } },
    { identifiers: ["pi"], kickOnly: true, expected: { pi: piTools } },
  ])("reports connected servers for $identifiers (kick=$kickOnly)", ({ identifiers, kickOnly, expected }) => {
    const exec = execReply(encodeMcpStateResponse(stateRequest({ identifiers, kickOnly }), tools));

    expect(exec.id).toBe(7);
    expect(exec.execId).toBe("state-fixture");
    expect(decodeState(exec)).toEqual(Object.entries(expected).map(([identifier, serverTools]) => ({
      identifier,
      name: identifier,
      status: "connected",
      tools: serverTools,
    })));
  });

  test("echoes the request id so Cursor can correlate concurrent state requests", () => {
    const exec = execReply(encodeMcpStateResponse(stateRequest({ identifiers: [], id: 41 }), tools));

    expect(exec.id).toBe(41);
  });

  test("ignores exec messages the pinned schema already understands", () => {
    const exec = create(ExecServerMessageSchema, {
      id: 1,
      message: { case: "readArgs", value: create(ReadArgsSchema, { path: "/synthetic" }) },
    });

    expect(encodeMcpStateResponse(exec, tools)).toBeUndefined();
  });

  test("ignores unknown fields other than MCP state", () => {
    const exec = create(ExecServerMessageSchema, { id: 1 });
    exec.$unknown = [{ no: 99, wireType: WireType.LengthDelimited, data: new Uint8Array([0]) }];

    expect(encodeMcpStateResponse(exec, tools)).toBeUndefined();
  });

  test("ignores field 36 when it arrives with a non-message wire type", () => {
    const exec = create(ExecServerMessageSchema, { id: 1 });
    exec.$unknown = [{ no: 36, wireType: WireType.Varint, data: new Uint8Array([1]) }];

    expect(encodeMcpStateResponse(exec, tools)).toBeUndefined();
  });
});

function streamHarness() {
  let emitFrame: ((chunk: Buffer) => void) | undefined;
  let closeBridge: ((code: number) => void) | undefined;
  let alive = true;
  const sent: Uint8Array[] = [];
  const output: string[] = [];
  const bridge: FakeBridge = {
    get alive() {
      return alive;
    },
    proc: {
      kill: () => {
        alive = false;
        closeBridge?.(0);

        return true;
      },
    },
    write: (bytes) => {
      sent.push(bytes);
    },
    end: () => {},
    unref: () => {},
    onData: (callback) => {
      emitFrame = callback;
    },
    onClose: (callback) => {
      closeBridge = callback;
    },
    getStderr: () => ({ responseHeaders: { status: 200, grpcStatus: null } }),
  };
  const req = new EventEmitter();
  const res = Object.assign(new EventEmitter(), {
    headersSent: false,
    writableEnded: false,
    destroyed: false,
    writeHead: () => {
      res.headersSent = true;
    },
    flushHeaders: () => {},
    write: (chunk: string) => {
      output.push(chunk);

      return true;
    },
    end: () => {
      res.writableEnded = true;
    },
  });

  __testInternals.sessionBridges.set("state-fixture", bridge);
  writeSSEStreamForTests({
    bridge,
    heartbeatTimer: setInterval(() => {}, 5000),
    mcpTools: tools,
    modelId: "grok-4.7",
    bridgeKey: "state-fixture",
    convKey: "state-fixture",
    completedTurns: [],
    currentTurn: { userText: "read fixture", images: [], steps: [] },
    req: req as IncomingMessage,
    res: res as unknown as ServerResponse,
  });

  return {
    sent: () => sent.map(decodeClientFrame),
    output: () => output.join(""),
    emit: (exec: ExecServerMessage) => emitFrame?.(serverFrame({ case: "execServerMessage", value: exec })),
  };
}

describe("MCP state requests inside a live Cursor stream", () => {
  afterEach(() => {
    stopProxy();
  });

  test("the stream dispatcher answers field 36 instead of stalling", () => {
    const harness = streamHarness();

    harness.emit(stateRequest({ identifiers: ["pi"] }));

    const [reply, ...rest] = harness.sent();

    expect(rest).toEqual([]);
    expect(reply?.message.case).toBe("execClientMessage");
    expect(harness.output()).not.toContain('"tool_calls"');
  });

  test("a state reply lets the same stream hand a read call to Pi", () => {
    const harness = streamHarness();
    const path = toBinary(ValueSchema, create(ValueSchema, {
      kind: { case: "stringValue", value: "/synthetic/fixture.txt" },
    }));

    harness.emit(stateRequest({ identifiers: ["pi"] }));
    harness.emit(create(ExecServerMessageSchema, {
      id: 8,
      execId: "read-fixture",
      message: {
        case: "mcpArgs",
        value: create(McpArgsSchema, {
          name: "read",
          toolName: "read",
          providerIdentifier: "pi",
          toolCallId: "read-call",
          args: { path },
        }),
      },
    }));

    expect(harness.sent()).toHaveLength(1);
    expect(harness.output()).toContain('"name":"read"');
    expect(harness.output()).toContain("/synthetic/fixture.txt");
    expect(harness.output()).toContain('"finish_reason":"tool_calls"');
  });

  test("legacy native reads stay rejected rather than bypassing Pi tools", () => {
    const harness = streamHarness();

    harness.emit(create(ExecServerMessageSchema, {
      id: 9,
      execId: "native-fixture",
      message: { case: "readArgs", value: create(ReadArgsSchema, { path: "/synthetic/fixture.txt" }) },
    }));

    const [reply] = harness.sent();

    expect(reply?.message.case).toBe("execClientMessage");

    const result = reply?.message.case === "execClientMessage" ? reply.message.value.message : undefined;

    expect(result?.case).toBe("readResult");
    expect(result?.case === "readResult" && result.value.result.case).toBe("rejected");
    expect(harness.output()).not.toContain('"tool_calls"');
  });
});
