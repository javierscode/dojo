import { DojoId } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Effect, type Layer, Option } from "effect";
import { Reference } from "../../../domain/entities/reference.entity";
import { ReferenceRepository } from "../../../domain/repositories/reference.repository";

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

const OWNERSHIP = new Reference({ slug: "ownership", text: "# Ownership cheat sheet\n" });
const BORROWING = new Reference({ slug: "borrowing", text: "# Borrowing\n" });

/** `seed` puts a reference in the Dojo's `reference/`, as `<slug>.md`. */
export const referenceRepositoryConformance = <R>(
  layer: Layer.Layer<ReferenceRepository | R, unknown>,
  seed: (dojoId: DojoId, reference: Reference) => Effect.Effect<void, never, R>,
): void => {
  describe("ReferenceRepository", () => {
    describe("given a Dojo with references", () => {
      it.effect("should list them by slug", () =>
        Effect.gen(function* () {
          // Given
          const references = yield* ReferenceRepository;
          yield* seed(RUST, OWNERSHIP);
          yield* seed(RUST, BORROWING);

          // When
          const listed = yield* references.list(RUST);

          // Then
          expect(listed).toEqual([BORROWING, OWNERSHIP]);
        }).pipe(Effect.provide(layer)),
      );

      it.effect("should get one by its slug, and none for a slug no reference has", () =>
        Effect.gen(function* () {
          // Given
          const references = yield* ReferenceRepository;
          yield* seed(RUST, OWNERSHIP);

          // When
          const found = yield* references.get(RUST, "ownership");

          // Then
          expect({ found, missing: yield* references.get(RUST, "lifetimes") }).toEqual({
            found: Option.some(OWNERSHIP),
            missing: Option.none(),
          });
        }).pipe(Effect.provide(layer)),
      );
    });

    describe("given a Dojo without references", () => {
      it.effect("should list none", () =>
        Effect.gen(function* () {
          // Given
          const references = yield* ReferenceRepository;

          // When
          const listed = yield* references.list(RUST);

          // Then
          expect(listed).toEqual([]);
        }).pipe(Effect.provide(layer)),
      );
    });
  });
};
