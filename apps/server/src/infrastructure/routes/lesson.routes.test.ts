import { DojoId } from "@dojo/api-schema";
import { Effect, ManagedRuntime, Ref } from "effect";
import { describe, expect, it } from "vitest";
import * as DojoMother from "../../domain/entities/dojo.mother";
import { createInMemoryIpcRegistry } from "../electron/in-memory-ipc-registry";
import * as InMemoryDojoRepository from "../repositories/dojo/in-memory-dojo.repository";
import { registerLessonRoutes } from "./lesson.routes";

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

describe("lessonRoutes", () => {
  describe("given a valid request", () => {
    it("should reach listLessonsController on lesson.list", async () => {
      // Given
      const registry = createInMemoryIpcRegistry();
      const runtime = ManagedRuntime.make(InMemoryDojoRepository.layer);
      await runtime.runPromise(
        InMemoryDojoRepository.InMemoryDojoStore.use((store) =>
          Ref.set(store.dojos, [DojoMother.create({ id: RUST })]),
        ).pipe(Effect.asVoid),
      );
      registerLessonRoutes(registry, runtime);

      // When
      const response = await registry
        .invoke("lesson.list", { dojoId: RUST })
        .finally(() => runtime.dispose());

      // Then
      expect(response).toEqual({ status: 200, body: [] });
    });
  });
});
