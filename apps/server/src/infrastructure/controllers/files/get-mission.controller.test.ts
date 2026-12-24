import { DojoId } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Effect, Layer, Ref } from "effect";
import * as DojoMother from "@/domain/entities/dojo.mother";
import { Mission } from "@/domain/entities/mission.entity";
import * as InMemoryDojoRepository from "@/infrastructure/repositories/dojo/in-memory-dojo.repository";
import * as InMemoryMissionRepository from "@/infrastructure/repositories/files/in-memory-mission.repository";
import { getMissionController } from "./get-mission.controller";

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

const MISSION = [
  "# Rust para firmware en ESP32",
  "Quiero llevar mi firmware de C a Rust.",
  "## Success looks like",
  "- Un blinky.",
  "- Un sensor por I2C.",
  "## Constraints",
  "- 5 horas por semana.",
  "## Out of scope",
  "- Bluetooth.",
  "",
].join("\n");

describe("getMissionController", () => {
  describe("given a mission that meets its contract", () => {
    it.effect("should read its parts", () =>
      Effect.gen(function* () {
        // Given
        yield* seed({ mission: MISSION });

        // When
        const response = yield* getMissionController({ dojoId: RUST });

        // Then
        expect(response).toEqual({
          status: 200,
          body: {
            kind: "valid",
            name: "Rust para firmware en ESP32",
            why: "Quiero llevar mi firmware de C a Rust.",
            successLooksLike: ["Un blinky.", "Un sensor por I2C."],
            constraints: ["5 horas por semana."],
            outOfScope: ["Bluetooth."],
          },
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a mission that breaks its contract", () => {
    it.effect("should read it as the tutor wrote it", () =>
      Effect.gen(function* () {
        // Given
        yield* seed({ mission: "# Draft\nSome text" });

        // When
        const response = yield* getMissionController({ dojoId: RUST });

        // Then
        expect(response).toEqual({
          status: 200,
          body: { kind: "raw", markdown: "# Draft\nSome text" },
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a Dojo with no mission yet", () => {
    it.effect("should read it as missing", () =>
      Effect.gen(function* () {
        // Given
        yield* seed({});

        // When
        const response = yield* getMissionController({ dojoId: RUST });

        // Then
        expect(response).toEqual({ status: 200, body: { kind: "missing" } });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given an unknown Dojo", () => {
    it.effect("should fail to read it", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = "9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d";

        // When
        const response = yield* getMissionController({ dojoId });

        // Then
        expect(response).toEqual({ status: 404, body: { _tag: "DojoNotFound" } });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a Dojo id that is not one", () => {
    it.effect("should fail to read it", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = "../rust";

        // When
        const response = yield* getMissionController({ dojoId });

        // Then
        expect(response).toEqual({ status: 400, body: { _tag: "InvalidRequest" } });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given the mission cannot be read", () => {
    it.effect("should fail to read it", () =>
      Effect.gen(function* () {
        // Given
        yield* seedDojo();

        // When
        const response = yield* getMissionController({ dojoId: RUST });

        // Then
        expect(response).toEqual({ status: 500, body: { _tag: "InternalError" } });
      }).pipe(
        Effect.provide(
          Layer.mergeAll(InMemoryDojoRepository.layer, InMemoryMissionRepository.layerFailing),
        ),
      ),
    );
  });
});

function fakes() {
  return Layer.mergeAll(InMemoryDojoRepository.layer, InMemoryMissionRepository.layer);
}

const seedDojo = Effect.fn(function* () {
  const dojos = yield* InMemoryDojoRepository.InMemoryDojoStore;
  yield* Ref.set(dojos.dojos, [DojoMother.create({ id: RUST })]);
});

const seed = Effect.fn(function* ({ mission }: { mission?: string }) {
  yield* seedDojo();
  if (mission === undefined) return;
  const missions = yield* InMemoryMissionRepository.InMemoryMissionStore;
  yield* Ref.set(missions.missions, new Map([[RUST, new Mission({ text: mission })]]));
});
