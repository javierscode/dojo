import { DojoId } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Effect, type Layer, Option } from "effect";
import { Mission } from "../../../domain/entities/mission.entity";
import { MissionRepository } from "../../../domain/repositories/mission.repository";

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

/** `seed` puts the Dojo's `MISSION.md` where the repository reads it. */
export const missionRepositoryConformance = <R>(
  layer: Layer.Layer<MissionRepository | R, unknown>,
  seed: (dojoId: DojoId, mission: Mission) => Effect.Effect<void, never, R>,
): void => {
  describe("MissionRepository", () => {
    describe("given a Dojo with its mission", () => {
      it.effect("should give its raw text", () =>
        Effect.gen(function* () {
          // Given
          const missions = yield* MissionRepository;
          yield* seed(RUST, new Mission({ text: "# Rust para firmware\nPorque sí.\n" }));

          // When
          const found = yield* missions.get(RUST);

          // Then
          expect(found).toEqual(
            Option.some(new Mission({ text: "# Rust para firmware\nPorque sí.\n" })),
          );
        }).pipe(Effect.provide(layer)),
      );
    });

    describe("given a Dojo without a mission", () => {
      it.effect("should give none", () =>
        Effect.gen(function* () {
          // Given
          const missions = yield* MissionRepository;

          // When
          const found = yield* missions.get(RUST);

          // Then
          expect(found).toEqual(Option.none());
        }).pipe(Effect.provide(layer)),
      );
    });
  });
};
