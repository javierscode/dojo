import { DojoId } from "@dojo/api-schema";
import { Effect, Layer, ManagedRuntime, Ref } from "effect";
import { describe, expect, it } from "vitest";
import * as SessionSupervisor from "@/application/supervisors/session/session.supervisor";
import * as DojoMother from "@/domain/entities/dojo.mother";
import { createInMemoryIpcRegistry } from "@/infrastructure/electron/in-memory-ipc-registry";
import * as InMemoryClientEventRepository from "@/infrastructure/repositories/client-event/in-memory-client-event.repository";
import * as InMemoryConnectionRepository from "@/infrastructure/repositories/connection/in-memory-connection.repository";
import * as InMemoryDojoRepository from "@/infrastructure/repositories/dojo/in-memory-dojo.repository";
import * as InMemoryLearningRecordRepository from "@/infrastructure/repositories/files/in-memory-learning-record.repository";
import * as InMemoryMissionRepository from "@/infrastructure/repositories/files/in-memory-mission.repository";
import * as InMemoryReferenceRepository from "@/infrastructure/repositories/files/in-memory-reference.repository";
import * as InMemoryLessonFileRepository from "@/infrastructure/repositories/lesson/in-memory-lesson-file.repository";
import * as InMemoryLessonProgressRepository from "@/infrastructure/repositories/lesson/in-memory-lesson-progress.repository";
import * as InMemoryMcpServerRepository from "@/infrastructure/repositories/mcp-server/in-memory-mcp-server.repository";
import * as InMemoryProviderRepository from "@/infrastructure/repositories/provider/in-memory-provider.repository";
import * as InMemoryTranscriptRepository from "@/infrastructure/repositories/transcript/in-memory-transcript.repository";
import { registerLessonRoutes } from "./lesson.routes";

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

describe("lessonRoutes", () => {
  describe("given a valid request", () => {
    it("should reach listLessonsController on lesson.list", async () => {
      // Given
      const { registry, runtime } = await setUp();

      // When
      const response = await registry
        .invoke("lesson.list", { dojoId: RUST })
        .finally(() => runtime.dispose());

      // Then
      expect(response).toEqual({ status: 200, body: [] });
    });

    it("should reach getLessonController on lesson.get", async () => {
      // Given
      const { registry, runtime } = await setUp();

      // When
      const response = await registry
        .invoke("lesson.get", { dojoId: RUST, number: 1 })
        .finally(() => runtime.dispose());

      // Then
      expect(response).toEqual({ status: 404, body: { _tag: "LessonNotFound" } });
    });

    it("should reach answerQuizController on lesson.answerQuiz", async () => {
      // Given
      const { registry, runtime } = await setUp();

      // When
      const response = await registry
        .invoke("lesson.answerQuiz", { dojoId: RUST, number: 1, blockId: "w1", option: 0 })
        .finally(() => runtime.dispose());

      // Then
      expect(response).toEqual({ status: 404, body: { _tag: "LessonNotFound" } });
    });

    it("should reach answerBlockController on lesson.answerBlock", async () => {
      // Given
      const { registry, runtime } = await setUp();

      // When
      const response = await registry
        .invoke("lesson.answerBlock", { dojoId: RUST, number: 1, blockId: "f1", text: "s.len()" })
        .finally(() => runtime.dispose());

      // Then
      expect(response).toEqual({ status: 404, body: { _tag: "LessonNotFound" } });
    });

    it("should reach revealSolutionController on lesson.revealSolution", async () => {
      // Given
      const { registry, runtime } = await setUp();

      // When
      const response = await registry
        .invoke("lesson.revealSolution", { dojoId: RUST, number: 1, blockId: "f1" })
        .finally(() => runtime.dispose());

      // Then
      expect(response).toEqual({ status: 404, body: { _tag: "LessonNotFound" } });
    });

    it("should reach saveBlockAnswerController on lesson.saveBlockAnswer", async () => {
      // Given
      const { registry, runtime } = await setUp();

      // When
      const response = await registry
        .invoke("lesson.saveBlockAnswer", { dojoId: RUST, number: 1, blockId: "order", value: [3] })
        .finally(() => runtime.dispose());

      // Then
      expect(response).toEqual({ status: 404, body: { _tag: "LessonNotFound" } });
    });

    it("should reach saveBlockStateController on lesson.saveBlockState", async () => {
      // Given
      const { registry, runtime } = await setUp();

      // When
      const response = await registry
        .invoke("lesson.saveBlockState", { dojoId: RUST, number: 1, blockId: "order", value: {} })
        .finally(() => runtime.dispose());

      // Then
      expect(response).toEqual({ status: 404, body: { _tag: "LessonNotFound" } });
    });

    it("should reach finishLessonController on lesson.finish", async () => {
      // Given
      const { registry, runtime } = await setUp();

      // When
      const response = await registry
        .invoke("lesson.finish", { dojoId: RUST, number: 1 })
        .finally(() => runtime.dispose());

      // Then
      expect(response).toEqual({ status: 404, body: { _tag: "LessonNotFound" } });
    });

    it("should reach startNextLessonController on lesson.startNext", async () => {
      // Given
      const { registry, runtime } = await setUp();

      // When
      const response = await registry
        .invoke("lesson.startNext", { dojoId: RUST })
        .finally(() => runtime.dispose());

      // Then
      expect(response).toEqual({ status: 409, body: { _tag: "LessonNotReviewed" } });
    });
  });
});

async function setUp() {
  const registry = createInMemoryIpcRegistry();
  const runtime = ManagedRuntime.make(
    SessionSupervisor.layer.pipe(
      Layer.provideMerge(
        Layer.mergeAll(
          InMemoryDojoRepository.layer,
          InMemoryLessonFileRepository.layer,
          InMemoryLessonProgressRepository.layer,
          InMemoryReferenceRepository.layer,
          InMemoryTranscriptRepository.layer,
          InMemoryProviderRepository.layer,
          InMemoryConnectionRepository.layer,
          InMemoryClientEventRepository.layer,
          InMemoryLearningRecordRepository.layer,
          InMemoryMissionRepository.layer,
          InMemoryMcpServerRepository.layer,
        ),
      ),
    ),
  );
  await runtime.runPromise(
    InMemoryDojoRepository.InMemoryDojoStore.use((store) =>
      Ref.set(store.dojos, [DojoMother.create({ id: RUST })]),
    ).pipe(Effect.asVoid),
  );
  registerLessonRoutes(registry, runtime);
  return { registry, runtime };
}
