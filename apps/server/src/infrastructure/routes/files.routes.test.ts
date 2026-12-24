import { DojoId } from "@dojo/api-schema";
import { Effect, Layer, ManagedRuntime, Ref } from "effect";
import { describe, expect, it } from "vitest";
import * as DojoMother from "@/domain/entities/dojo.mother";
import { createInMemoryIpcRegistry } from "@/infrastructure/electron/in-memory-ipc-registry";
import * as InMemoryDojoRepository from "@/infrastructure/repositories/dojo/in-memory-dojo.repository";
import * as InMemoryLearningRecordRepository from "@/infrastructure/repositories/files/in-memory-learning-record.repository";
import * as InMemoryMissionRepository from "@/infrastructure/repositories/files/in-memory-mission.repository";
import * as InMemoryReferenceRepository from "@/infrastructure/repositories/files/in-memory-reference.repository";
import * as InMemoryResourcesRepository from "@/infrastructure/repositories/files/in-memory-resources.repository";
import { registerFilesRoutes } from "./files.routes";

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

describe("filesRoutes", () => {
  describe("given a valid request", () => {
    it("should reach getMissionController on files.getMission", async () => {
      // Given
      const { registry, runtime } = await registered();

      // When
      const response = await registry
        .invoke("files.getMission", { dojoId: RUST })
        .finally(() => runtime.dispose());

      // Then
      expect(response).toEqual({ status: 200, body: { kind: "missing" } });
    });

    it("should reach getResourcesController on files.getResources", async () => {
      // Given
      const { registry, runtime } = await registered();

      // When
      const response = await registry
        .invoke("files.getResources", { dojoId: RUST })
        .finally(() => runtime.dispose());

      // Then
      expect(response).toEqual({ status: 200, body: { kind: "missing" } });
    });

    it("should reach listLearningRecordsController on files.listLearningRecords", async () => {
      // Given
      const { registry, runtime } = await registered();

      // When
      const response = await registry
        .invoke("files.listLearningRecords", { dojoId: RUST })
        .finally(() => runtime.dispose());

      // Then
      expect(response).toEqual({ status: 200, body: [] });
    });

    it("should reach listReferencesController on files.listReferences", async () => {
      // Given
      const { registry, runtime } = await registered();

      // When
      const response = await registry
        .invoke("files.listReferences", { dojoId: RUST })
        .finally(() => runtime.dispose());

      // Then
      expect(response).toEqual({ status: 200, body: [] });
    });

    it("should reach getReferenceController on files.getReference", async () => {
      // Given
      const { registry, runtime } = await registered();

      // When
      const response = await registry
        .invoke("files.getReference", { dojoId: RUST, slug: "ownership" })
        .finally(() => runtime.dispose());

      // Then
      expect(response).toEqual({ status: 200, body: { kind: "missing" } });
    });
  });
});

async function registered() {
  const registry = createInMemoryIpcRegistry();
  const runtime = ManagedRuntime.make(
    Layer.mergeAll(
      InMemoryDojoRepository.layer,
      InMemoryMissionRepository.layer,
      InMemoryResourcesRepository.layer,
      InMemoryLearningRecordRepository.layer,
      InMemoryReferenceRepository.layer,
    ),
  );
  await runtime.runPromise(
    InMemoryDojoRepository.InMemoryDojoStore.use((store) =>
      Ref.set(store.dojos, [DojoMother.create({ id: RUST })]),
    ).pipe(Effect.asVoid),
  );
  registerFilesRoutes(registry, runtime);
  return { registry, runtime };
}
