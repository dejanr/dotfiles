import { create, fromBinary, toBinary } from "@bufbuild/protobuf";
import {
  AgentClientMessageSchema,
  AgentServerMessageSchema,
  InteractionUpdateSchema,
  TextDeltaUpdateSchema,
  type AgentClientMessage,
  type AgentServerMessage,
} from "./proto/agent_pb.js";
import { getProxyAuthToken, type BridgeFactory } from "./proxy.js";

export type FakeBridge = ReturnType<BridgeFactory>;

export type CursorError = { code: string; message: string };

export type BridgeControls = {
  send: (frame: Buffer) => void;
  close: (exitCode?: number) => void;
};

export type BridgeScript = {
  exitCode?: number;
  stderr?: ReturnType<FakeBridge["getStderr"]>;
  onOpen?: (controls: BridgeControls) => void;
  onMessage?: (message: AgentClientMessage, controls: BridgeControls) => void;
};

const END_STREAM_FLAG = 0b10;

export function connectFrame(bytes: Uint8Array, flags = 0): Buffer {
  const frame = Buffer.alloc(bytes.length + 5);
  frame[0] = flags;
  frame.writeUInt32BE(bytes.length, 1);
  frame.set(bytes, 5);

  return frame;
}

export function serverFrame(message: AgentServerMessage["message"]): Buffer {
  return connectFrame(toBinary(AgentServerMessageSchema, create(AgentServerMessageSchema, { message })));
}

export function textFrame(text: string): Buffer {
  return serverFrame({
    case: "interactionUpdate",
    value: create(InteractionUpdateSchema, {
      message: { case: "textDelta", value: create(TextDeltaUpdateSchema, { text }) },
    }),
  });
}

export function endStream(error?: CursorError): Buffer {
  return connectFrame(Buffer.from(JSON.stringify(error ? { error } : {})), END_STREAM_FLAG);
}

export function decodeClientFrame(frame: Uint8Array): AgentClientMessage {
  return fromBinary(AgentClientMessageSchema, frame.subarray(5));
}

/** A bridge double that delivers frames asynchronously, like the real subprocess. */
export function scriptedBridge(script: BridgeScript = {}): FakeBridge {
  let alive = true;
  let onData: ((chunk: Buffer) => void) | undefined;
  let onClose: ((code: number) => void) | undefined;
  const queued: Buffer[] = [];

  const flush = () => {
    if (!onData) {
      return;
    }

    for (const frame of queued.splice(0)) {
      onData(frame);
    }
  };
  const controls: BridgeControls = {
    send: (frame) => {
      queued.push(frame);
      queueMicrotask(flush);
    },
    close: (exitCode = script.exitCode ?? 0) => {
      if (!alive) {
        return;
      }

      alive = false;
      queueMicrotask(() => onClose?.(exitCode));
    },
  };

  return {
    get alive() {
      return alive;
    },
    proc: {
      kill: () => {
        controls.close();

        return true;
      },
    },
    end: () => controls.close(),
    unref: () => {},
    getStderr: () => script.stderr ?? {},
    write: (bytes) => {
      if (!script.onMessage) {
        return;
      }

      const message = decodeClientFrame(bytes);
      queueMicrotask(() => script.onMessage?.(message, controls));
    },
    onData: (callback) => {
      onData = callback;
      queueMicrotask(() => script.onOpen?.(controls));
      queueMicrotask(flush);
    },
    onClose: (callback) => {
      onClose = callback;
    },
  };
}

export type ChatMessage = { role: "user" | "assistant" | "system"; content: string };

export async function postChat({
  port,
  messages,
  stream = true,
  sessionId,
  model = "grok-4.7-high",
}: {
  port: number;
  messages: ChatMessage[];
  stream?: boolean;
  sessionId?: string;
  model?: string;
}): Promise<{ status: number; body: string }> {
  const response = await fetch(`http://127.0.0.1:${port}/v1/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${getProxyAuthToken()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model, stream, messages, ...(sessionId && { pi_session_id: sessionId }) }),
    signal: AbortSignal.timeout(5000),
  });

  return { status: response.status, body: await response.text() };
}
