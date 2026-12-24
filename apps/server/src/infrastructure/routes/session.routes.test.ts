import { DojoId, type SendMessageQueuedResponseDto } from "@dojo/api-schema";
import { Effect, Layer, ManagedRuntime, Option, Ref } from "effect";
import { describe, expect, it } from "vitest";
import * as SessionSupervisor from "@/application/supervisors/session/session.supervisor";
import { Connection } from "@/domain/entities/connection.entity";
import { createDojoController } from "@/infrastructure/controllers/dojo/create-dojo.controller";
import { createInMemoryIpcRegistry } from "@/infrastructure/electron/in-memory-ipc-registry";
import * as InMemoryClientEventRepository from "@/infrastructure/repositories/client-event/in-memory-client-event.repository";
import * as InMemoryLearningRecordRepository from "@/infrastructure/repositories/files/in-memory-learning-record.repository";
import * as InMemoryMissionRepository from "@/infrastructure/repositories/files/in-memory-mission.repository";
import * as InMemoryMcpServerRepository from "@/infrastructure/repositories/mcp-server/in-memory-mcp-server.repository";
import * as InMemoryLessonProgressRepository from "@/infrastructure/repositories/lesson/in-memory-lesson-progress.repository";
import * as InMemoryConnectionRepository from "@/infrastructure/repositories/connection/in-memory-connection.repository";
import * as InMemoryDojoRepository from "@/infrastructure/repositories/dojo/in-memory-dojo.repository";
import * as InMemoryProviderRepository from "@/infrastructure/repositories/provider/in-memory-provider.repository";
import * as InMemoryTranscriptRepository from "@/infrastructure/repositories/transcript/in-memory-transcript.repository";
import { registerSessionRoutes } from "./session.routes";

describe("sessionRoutes", () => {
  describe("given a valid request", () => {
    it("should reach getTranscriptController on session.getTranscript", async () => {
      // Given
      const { registry, runtime, dojoId } = await registered();

      // When
      const response = await registry
        .invoke("session.getTranscript", { dojoId })
        .finally(() => runtime.dispose());

      // Then
      expect(response).toEqual({
        status: 200,
        body: {
          seq: 0,
          turn: "tutor",
          items: [],
          queued: [],
          tutorWriting: false,
          previous: null,
        },
      });
    });

    it("should reach sendMessageController on session.send", async () => {
      // Given
      const { registry, runtime, dojoId } = await registered();

      // When
      const response = await registry
        .invoke("session.send", { dojoId, segments: [{ _tag: "Text", text: "Para un ESP32" }] })
        .finally(() => runtime.dispose());

      // Then
      expect(response).toEqual({ status: 202, body: { queued: { id: expect.any(String) } } });
    });

    it("should reach deleteQueuedMessageController on session.deleteQueued", async () => {
      // Given
      const { registry, runtime, dojoId } = await registered();
      const sent = await registry.invoke("session.send", {
        dojoId,
        segments: [{ _tag: "Text", text: "Para un ESP32" }],
      });
      const { id } = (sent.body as SendMessageQueuedResponseDto).queued;

      // When
      const response = await registry
        .invoke("session.deleteQueued", { dojoId, id })
        .finally(() => runtime.dispose());

      // Then
      expect(response).toEqual({ status: 200, body: {} });
    });

    it("should reach stopTurnController on session.stop", async () => {
      // Given
      const { registry, runtime, dojoId } = await registered();

      // When
      const response = await registry
        .invoke("session.stop", { dojoId })
        .finally(() => runtime.dispose());

      // Then
      expect(response).toEqual({ status: 200, body: {} });
    });

    it("should reach retryTurnController on session.retry", async () => {
      // Given
      const { registry, runtime, dojoId } = await registered();

      // When
      const response = await registry
        .invoke("session.retry", { dojoId })
        .finally(() => runtime.dispose());

      // Then
      expect(response).toEqual({ status: 409, body: { _tag: "NothingToRetry" } });
    });
  });
});

// A Dojo whose tutor is still on its first reply, which the provider fake never ends.
async function registered() {
  const registry = createInMemoryIpcRegistry();
  const runtime = ManagedRuntime.make(
    SessionSupervisor.layer.pipe(
      Layer.provideMerge(
        Layer.mergeAll(
          InMemoryDojoRepository.layer,
          InMemoryTranscriptRepository.layer,
          InMemoryProviderRepository.layer,
          InMemoryConnectionRepository.layer,
          InMemoryClientEventRepository.layer,
          InMemoryLearningRecordRepository.layer,
          InMemoryMissionRepository.layer,
          InMemoryMcpServerRepository.layer,
          InMemoryLessonProgressRepository.layer,
        ),
      ),
    ),
  );
  const created = await runtime.runPromise(
    InMemoryConnectionRepository.InMemoryConnectionStore.use((store) =>
      Ref.set(
        store.connection,
        new Connection({ inUse: Option.some("claude-code"), apiKey: Option.none() }),
      ),
    ).pipe(Effect.andThen(createDojoController({ topic: "Rust" }))),
  );
  registerSessionRoutes(registry, runtime);
  return { registry, runtime, dojoId: DojoId.make((created.body as { id: string }).id) };
}
