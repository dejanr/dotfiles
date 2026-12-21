import { once } from "node:events";
import {
  createServer,
  type IncomingHttpHeaders,
  type ServerHttp2Session,
  type ServerHttp2Stream,
} from "node:http2";
import { create, fromBinary, fromJson, toBinary, type JsonValue, type MessageInitShape } from "@bufbuild/protobuf";
import { ValueSchema } from "@bufbuild/protobuf/wkt";
import {
  AgentClientMessageSchema,
  AgentServerMessageSchema,
  AskQuestionArgsSchema,
  AskQuestionInteractionQuerySchema,
  ConversationStateStructureSchema,
  ConversationTokenDetailsSchema,
  ExecServerMessageSchema,
  GetUsableModelsResponseSchema,
  InteractionQuerySchema,
  InteractionUpdateSchema,
  McpArgsSchema,
  ModelDetailsSchema,
  RequestContextArgsSchema,
  TextDeltaUpdateSchema,
  ThinkingDeltaUpdateSchema,
  ThinkingDetailsSchema,
  type AgentClientMessage,
  type AgentRunRequest,
  type AgentServerMessage,
  type ExecClientMessage,
  type InteractionResponse,
  type RequestContext,
} from "./proto/agent_pb.js";

const RUN_PATH = "/agent.v1.AgentService/Run";
const MODELS_PATH = "/agent.v1.AgentService/GetUsableModels";
const END_STREAM_FLAG = 0b10;

export type FakeModel = { id: string; name: string; reasoning: boolean };

export type CursorError = { code: string; message: string };

export type RecordedRun = {
  headers: IncomingHttpHeaders;
  request: AgentRunRequest;
  received: AgentClientMessage[];
};

export type ToolOutcome = {
  text: string;
  isError: boolean;
  images: { mimeType: string; data: Uint8Array }[];
};

/** One Cursor Run stream, seen from the model's side. */
export type CursorTurn = {
  run: RecordedRun;
  userText: string;
  modelId: string;
  requestContext: () => Promise<RequestContext>;
  thinking: (text: string) => void;
  text: (text: string) => void;
  /** Reports conversation size the way Cursor does in checkpoint updates. */
  checkpoint: (tokens: { usedTokens: number; maxTokens: number }) => void;
  callTool: (call: { name: string; args: Record<string, JsonValue> }) => Promise<ToolOutcome>;
  /** Blocks the run on an AskQuestion interaction query, as Cursor does. */
  askQuestion: () => Promise<InteractionResponse>;
  end: (error?: CursorError) => void;
  /** Resolves when the client tears the stream down. */
  closed: Promise<void>;
};

export type CursorBehaviour = (turn: CursorTurn) => Promise<void>;

export type FakeCursor = {
  url: string;
  runs: RecordedRun[];
  modelRequests: IncomingHttpHeaders[];
  unauthorized: IncomingHttpHeaders[];
  /** Behaviour failures, reported to the client as Connect errors and kept here for assertions. */
  failures: string[];
  setBehaviour: (behaviour: CursorBehaviour) => void;
  close: () => Promise<void>;
};

type Waiter = {
  select: (message: AgentClientMessage) => boolean;
  resolve: (message: AgentClientMessage) => void;
  reject: (error: Error) => void;
};

function connectFrame(bytes: Uint8Array, flags = 0): Buffer {
  const frame = Buffer.alloc(bytes.length + 5);
  frame[0] = flags;
  frame.writeUInt32BE(bytes.length, 1);
  frame.set(bytes, 5);

  return frame;
}

/** Splits a byte stream into Connect frame payloads. */
function frameReader(onFrame: (payload: Buffer) => void): (chunk: Buffer) => void {
  let pending = Buffer.alloc(0);

  return (chunk) => {
    pending = Buffer.concat([pending, chunk]);

    while (pending.length >= 5) {
      const length = pending.readUInt32BE(1);

      if (pending.length < 5 + length) {
        return;
      }

      onFrame(pending.subarray(5, 5 + length));
      pending = pending.subarray(5 + length);
    }
  };
}

export function isCancelAction({ message }: AgentClientMessage): boolean {
  return message.case === "conversationAction" && message.value.action.case === "cancelAction";
}

function execReply(message: AgentClientMessage, id: number): ExecClientMessage | undefined {
  if (message.message.case !== "execClientMessage" || message.message.value.id !== id) {
    return undefined;
  }

  return message.message.value;
}

function toolOutcome(reply: ExecClientMessage): ToolOutcome {
  if (reply.message.case !== "mcpResult") {
    throw new Error(`Expected an MCP result, got ${reply.message.case}`);
  }

  const result = reply.message.value.result;

  if (result.case !== "success") {
    throw new Error(`MCP call did not succeed: ${result.case}`);
  }

  const text = result.value.content
    .flatMap(({ content }) => (content.case === "text" ? [content.value.text] : []))
    .join("");
  const images = result.value.content.flatMap(({ content }) =>
    content.case === "image" ? [{ mimeType: content.value.mimeType, data: content.value.data }] : [],
  );

  return { text, isError: result.value.isError, images };
}

function serveModels(stream: ServerHttp2Stream, models: FakeModel[]): void {
  const response = create(GetUsableModelsResponseSchema, {
    models: models.map(({ id, name, reasoning }) => create(ModelDetailsSchema, {
      modelId: id,
      displayModelId: id,
      displayName: name,
      ...(reasoning && { thinkingDetails: create(ThinkingDetailsSchema) }),
    })),
  });

  stream.resume();
  stream.respond({ ":status": 200, "content-type": "application/proto" });
  stream.end(Buffer.from(toBinary(GetUsableModelsResponseSchema, response)));
}

async function serveRun({
  stream,
  headers,
  behaviour,
  runs,
  failures,
}: {
  stream: ServerHttp2Stream;
  headers: IncomingHttpHeaders;
  behaviour: CursorBehaviour;
  runs: RecordedRun[];
  failures: string[];
}): Promise<void> {
  const received: AgentClientMessage[] = [];
  const consumed = new Set<AgentClientMessage>();
  const waiters: Waiter[] = [];
  let closed = false;
  let ended = false;
  let nextExecId = 1;
  let nextQueryId = 1;
  const closedStream = once(stream, "close").then(() => undefined);
  const finish = (error?: CursorError) => {
    if (closed || ended) {
      return;
    }

    ended = true;
    stream.end(connectFrame(Buffer.from(JSON.stringify(error ? { error } : {})), END_STREAM_FLAG));
  };

  const offer = (message: AgentClientMessage) => {
    const index = waiters.findIndex(({ select }) => select(message));

    if (index === -1) {
      return;
    }

    const [waiter] = waiters.splice(index, 1);
    consumed.add(message);
    waiter?.resolve(message);
  };
  const waitFor = (select: (message: AgentClientMessage) => boolean) =>
    new Promise<AgentClientMessage>((resolve, reject) => {
      const earlier = received.find((message) => !consumed.has(message) && select(message));

      if (earlier) {
        consumed.add(earlier);
        resolve(earlier);

        return;
      }

      if (closed) {
        reject(new Error("Run stream closed while Cursor was waiting for the client"));

        return;
      }

      waiters.push({ select, resolve, reject });
    });

  stream.on("close", () => {
    closed = true;

    for (const waiter of waiters.splice(0)) {
      waiter.reject(new Error("Run stream closed while Cursor was waiting for the client"));
    }
  });
  stream.on("data", frameReader((payload) => {
    const message = fromBinary(AgentClientMessageSchema, payload);
    received.push(message);

    // Cursor ends the run as soon as the client cancels it.
    if (isCancelAction(message)) {
      finish();

      return;
    }

    offer(message);
  }));

  const first = await waitFor(({ message }) => message.case === "runRequest");

  if (first.message.case !== "runRequest") {
    throw new Error("Run stream did not start with a run request");
  }

  const request = first.message.value;
  const run: RecordedRun = { headers, request, received };
  const send = (message: AgentServerMessage["message"]) => {
    if (!closed && !ended) {
      stream.write(connectFrame(toBinary(AgentServerMessageSchema, create(AgentServerMessageSchema, { message }))));
    }
  };
  const exec = async (message: MessageInitShape<typeof ExecServerMessageSchema>["message"]) => {
    const id = nextExecId++;

    send({ case: "execServerMessage", value: create(ExecServerMessageSchema, { message, id, execId: `exec-${id}` }) });

    const reply = execReply(await waitFor((candidate) => execReply(candidate, id) !== undefined), id);

    if (!reply) {
      throw new Error(`No reply for exec ${id}`);
    }

    return reply;
  };
  const update = (message: MessageInitShape<typeof InteractionUpdateSchema>) => {
    send({ case: "interactionUpdate", value: create(InteractionUpdateSchema, message) });
  };
  const turn: CursorTurn = {
    run,
    userText: request.action?.action.case === "userMessageAction"
      ? request.action.action.value.userMessage?.text ?? ""
      : "",
    modelId: request.modelDetails?.modelId ?? "",
    requestContext: async () => {
      const reply = await exec({ case: "requestContextArgs", value: create(RequestContextArgsSchema) });

      if (reply.message.case !== "requestContextResult" || reply.message.value.result.case !== "success") {
        throw new Error("Client did not return a request context");
      }

      const context = reply.message.value.result.value.requestContext;

      if (!context) {
        throw new Error("Request context result was empty");
      }

      return context;
    },
    thinking: (text) => update({ message: { case: "thinkingDelta", value: create(ThinkingDeltaUpdateSchema, { text }) } }),
    text: (text) => update({ message: { case: "textDelta", value: create(TextDeltaUpdateSchema, { text }) } }),
    checkpoint: (tokens) => send({
      case: "conversationCheckpointUpdate",
      value: create(ConversationStateStructureSchema, {
        tokenDetails: create(ConversationTokenDetailsSchema, tokens),
      }),
    }),
    callTool: async ({ name, args }) => {
      const reply = await exec({
        case: "mcpArgs",
        value: create(McpArgsSchema, {
          name,
          toolName: name,
          providerIdentifier: "pi",
          toolCallId: `call_${crypto.randomUUID().slice(0, 8)}`,
          args: Object.fromEntries(Object.entries(args).map(([key, value]) => [
            key,
            toBinary(ValueSchema, fromJson(ValueSchema, value)),
          ])),
        }),
      });

      return toolOutcome(reply);
    },
    askQuestion: async () => {
      const id = nextQueryId++;

      send({
        case: "interactionQuery",
        value: create(InteractionQuerySchema, {
          id,
          query: {
            case: "askQuestionInteractionQuery",
            value: create(AskQuestionInteractionQuerySchema, {
              args: create(AskQuestionArgsSchema),
              toolCallId: `ask_${id}`,
            }),
          },
        }),
      });

      const reply = await waitFor(({ message }) => message.case === "interactionResponse" && message.value.id === id);

      if (reply.message.case !== "interactionResponse") {
        throw new Error(`No reply for interaction query ${id}`);
      }

      return reply.message.value;
    },
    end: finish,
    closed: closedStream,
  };

  runs.push(run);

  try {
    await behaviour(turn);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    if (!closed) {
      failures.push(message);
    }

    // Non-retryable, so a broken scenario fails once instead of being retried by the proxy.
    turn.end({ code: "failed_precondition", message: `fake Cursor behaviour failed: ${message}` });
  }

  turn.end();
}

export async function startFakeCursor({
  accessToken,
  models,
  behaviour,
}: {
  accessToken: string;
  models: FakeModel[];
  behaviour: CursorBehaviour;
}): Promise<FakeCursor> {
  const runs: RecordedRun[] = [];
  const modelRequests: IncomingHttpHeaders[] = [];
  const unauthorized: IncomingHttpHeaders[] = [];
  const failures: string[] = [];
  const sessions = new Set<ServerHttp2Session>();
  let current = behaviour;
  const server = createServer();

  server.on("session", (session) => {
    sessions.add(session);
    session.on("close", () => sessions.delete(session));
  });
  server.on("stream", (stream, headers) => {
    stream.on("error", () => {});

    if (headers.authorization !== `Bearer ${accessToken}`) {
      unauthorized.push(headers);
      stream.resume();
      stream.respond({ ":status": 401 }, { endStream: true });

      return;
    }

    if (headers[":path"] === MODELS_PATH) {
      modelRequests.push(headers);
      serveModels(stream, models);

      return;
    }

    if (headers[":path"] !== RUN_PATH) {
      stream.resume();
      stream.respond({ ":status": 404 }, { endStream: true });

      return;
    }

    stream.respond({ ":status": 200, "content-type": "application/connect+proto" });
    void serveRun({ stream, headers, behaviour: current, runs, failures }).catch((error: unknown) => {
      failures.push(error instanceof Error ? error.message : String(error));
      stream.close();
    });
  });

  server.listen(0, "127.0.0.1");
  await once(server, "listening");

  const address = server.address();

  if (!address || typeof address === "string") {
    throw new Error("Fake Cursor is not listening on a TCP port");
  }

  return {
    url: `http://127.0.0.1:${address.port}`,
    runs,
    modelRequests,
    unauthorized,
    failures,
    setBehaviour: (next) => {
      current = next;
    },
    close: async () => {
      for (const session of sessions) {
        session.destroy();
      }

      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
