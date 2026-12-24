import { Effect, Layer, ManagedRuntime, Option, Ref } from "effect";
import { describe, expect, it } from "vitest";
import * as SessionSupervisor from "@/application/supervisors/session/session.supervisor";
import { Connection } from "@/domain/entities/connection.entity";
import { createInMemoryIpcRegistry } from "@/infrastructure/electron/in-memory-ipc-registry";
import * as InMemoryClientEventRepository from "@/infrastructure/repositories/client-event/in-memory-client-event.repository";
import * as InMemoryLearningRecordRepository from "@/infrastructure/repositories/files/in-memory-learning-record.repository";
import * as InMemoryMissionRepository from "@/infrastructure/repositories/files/in-memory-mission.repository";
import * as InMemoryLessonProgressRepository from "@/infrastructure/repositories/lesson/in-memory-lesson-progress.repository";
import * as InMemoryMcpServerRepository from "@/infrastructure/repositories/mcp-server/in-memory-mcp-server.repository";
import * as InMemoryConnectionRepository from "@/infrastructure/repositories/connection/in-memory-connection.repository";
import * as InMemoryDojoRepository from "@/infrastructure/repositories/dojo/in-memory-dojo.repository";
import * as InMemoryProviderRepository from "@/infrastructure/repositories/provider/in-memory-provider.repository";
import * as InMemoryTranscriptRepository from "@/infrastructure/repositories/transcript/in-memory-transcript.repository";
import { registerDojoRoutes } from "./dojo.routes";

describe("dojoRoutes", () => {
  describe("given a valid request", () => {
    it("should reach createDojoController on dojo.create", async () => {
      // Given
      const { registry, runtime } = registered();

      // When
      const response = await registry
        .invoke("dojo.create", { topic: "Rust" })
        .finally(() => runtime.dispose());

      // Then
      expect(response).toEqual({
        status: 201,
        body: {
          id: expect.any(String),
          name: "Rust",
          phase: "planning",
          turn: "tutor",
          model: null,
          effort: null,
          missionSaved: false,
          archived: false,
        },
      });
    });

    it("should reach listDojosController on dojo.list", async () => {
      // Given
      const { registry, runtime } = registered();

      // When
      const response = await registry.invoke("dojo.list", {}).finally(() => runtime.dispose());

      // Then
      expect(response).toEqual({ status: 200, body: [] });
    });

    it("should reach setModelAndEffortController on dojo.setModelAndEffort", async () => {
      // Given
      const { registry, runtime } = registered();

      // When
      const response = await registry
        .invoke("dojo.setModelAndEffort", {
          dojoId: "0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f",
          model: "sonnet",
          effort: null,
        })
        .finally(() => runtime.dispose());

      // Then
      expect(response).toEqual({ status: 404, body: { _tag: "DojoNotFound" } });
    });

    it("should reach archiveDojoController on dojo.archive", async () => {
      // Given
      const { registry, runtime } = registered();

      // When
      const response = await registry
        .invoke("dojo.archive", { dojoId: "0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f" })
        .finally(() => runtime.dispose());

      // Then
      expect(response).toEqual({ status: 404, body: { _tag: "DojoNotFound" } });
    });

    it("should reach restoreDojoController on dojo.restore", async () => {
      // Given
      const { registry, runtime } = registered();

      // When
      const response = await registry
        .invoke("dojo.restore", { dojoId: "0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f" })
        .finally(() => runtime.dispose());

      // Then
      expect(response).toEqual({ status: 404, body: { _tag: "DojoNotFound" } });
    });
  });
});

function registered() {
  const registry = createInMemoryIpcRegistry();
  const runtime = ManagedRuntime.make(
    SessionSupervisor.layer.pipe(
      Layer.provideMerge(
        Layer.mergeAll(
          InMemoryDojoRepository.layer,
          InMemoryProviderRepository.layer,
          InMemoryConnectionRepository.layer,
          InMemoryTranscriptRepository.layer,
          InMemoryClientEventRepository.layer,
          InMemoryLearningRecordRepository.layer,
          InMemoryMissionRepository.layer,
          InMemoryMcpServerRepository.layer,
          InMemoryLessonProgressRepository.layer,
        ),
      ),
    ),
  );
  runtime.runSync(
    InMemoryConnectionRepository.InMemoryConnectionStore.use((store) =>
      Ref.set(
        store.connection,
        new Connection({ inUse: Option.some("claude-code"), apiKey: Option.none() }),
      ),
    ).pipe(Effect.asVoid),
  );
  registerDojoRoutes(registry, runtime);
  return { registry, runtime };
}
