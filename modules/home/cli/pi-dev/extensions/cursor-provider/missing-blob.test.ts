import { create } from "@bufbuild/protobuf";
import { afterEach, describe, expect, test } from "vitest";
import { GetBlobArgsSchema, KvServerMessageSchema, type ConversationStateStructure } from "./proto/agent_pb.js";
import { setBridgeFactoryForTests, startProxy, stopProxy } from "./proxy.js";
import { endStream, postChat, scriptedBridge, serverFrame } from "./test-support.js";

const missingConversation = {
  code: "failed_precondition",
  message: "Conversation data missing\n\nThis conversation's data is missing and can't be restored. Start a new chat to continue. (missing blob fixture)",
};

function checkpointFrame(checkpoint: ConversationStateStructure) {
  return serverFrame({ case: "conversationCheckpointUpdate", value: checkpoint });
}

function historyBlobId(scenario: "history" | "archive", checkpoint: ConversationStateStructure) {
  return scenario === "history" ? checkpoint.turns[0] : checkpoint.summaryArchives.at(-1);
}

describe("bridge retries rebuild the conversation blobs Cursor asks for", () => {
  afterEach(() => {
    stopProxy();
    setBridgeFactoryForTests();
  });

  test.each(["history", "archive"] as const)("%s blobs survive a transient failure", async (scenario) => {
    const missing: number[] = [];
    let attempts = 0;

    setBridgeFactoryForTests(() => {
      const attempt = ++attempts;

      return scriptedBridge({
        onMessage: (message, { send }) => {
          if (message.message.case === "runRequest") {
            const checkpoint = message.message.value.conversationState;

            if (!checkpoint) {
              throw new Error("Run request is missing its conversation state");
            }

            if (attempt === 1) {
              if (scenario === "archive") {
                checkpoint.turns = Array.from({ length: 21 }, () => checkpoint.turns[0] ?? new Uint8Array());
                send(checkpointFrame(checkpoint));
              }

              send(endStream({ code: "unavailable", message: "transient fixture" }));

              return;
            }

            const blobId = historyBlobId(scenario, checkpoint);

            expect(blobId, "Retry must include the rebuilt history reference").toBeDefined();
            send(checkpointFrame(checkpoint));
            send(serverFrame({
              case: "kvServerMessage",
              value: create(KvServerMessageSchema, {
                id: 1,
                message: { case: "getBlobArgs", value: create(GetBlobArgsSchema, { blobId }) },
              }),
            }));

            return;
          }

          if (message.message.case === "kvClientMessage" && message.message.value.message.case === "getBlobResult") {
            const found = (message.message.value.message.value.blobData?.length ?? 0) > 0;

            if (!found) {
              missing.push(attempt);
            }

            send(endStream(found ? undefined : missingConversation));
          }
        },
      });
    });

    const port = await startProxy(async () => "synthetic-token");

    for (const latest of ["read fixture", "continue"]) {
      const { body } = await postChat({
        port,
        sessionId: "blob-fixture",
        messages: [
          { role: "user", content: "Earlier request" },
          { role: "assistant", content: "Earlier response" },
          { role: "user", content: latest },
        ],
      });

      expect(body).not.toContain("Conversation data missing");
      expect(body).toContain('"finish_reason":"stop"');
    }

    expect(missing).toEqual([]);
    expect(attempts).toBe(3);
  });
});
