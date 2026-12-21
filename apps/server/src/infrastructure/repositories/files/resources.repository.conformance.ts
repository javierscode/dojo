import { DojoId } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Effect, type Layer, Option } from "effect";
import { Resources } from "../../../domain/entities/resources.entity";
import { ResourcesRepository } from "../../../domain/repositories/resources.repository";

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

/** `seed` puts the Dojo's `RESOURCES.md` where the repository reads it. */
export const resourcesRepositoryConformance = <R>(
  layer: Layer.Layer<ResourcesRepository | R, unknown>,
  seed: (dojoId: DojoId, resources: Resources) => Effect.Effect<void, never, R>,
): void => {
  describe("ResourcesRepository", () => {
    describe("given a Dojo with its resources", () => {
      it.effect("should give its raw text", () =>
        Effect.gen(function* () {
          // Given
          const resources = yield* ResourcesRepository;
          yield* seed(RUST, new Resources({ text: "# Resources\n## To learn from\n" }));

          // When
          const found = yield* resources.get(RUST);

          // Then
          expect(found).toEqual(
            Option.some(new Resources({ text: "# Resources\n## To learn from\n" })),
          );
        }).pipe(Effect.provide(layer)),
      );
    });

    describe("given a Dojo without resources", () => {
      it.effect("should give none", () =>
        Effect.gen(function* () {
          // Given
          const resources = yield* ResourcesRepository;

          // When
          const found = yield* resources.get(RUST);

          // Then
          expect(found).toEqual(Option.none());
        }).pipe(Effect.provide(layer)),
      );
    });
  });
};
