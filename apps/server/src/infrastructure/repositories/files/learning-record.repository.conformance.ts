import { DojoId } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Effect, type Layer, Option } from "effect";
import { LearningRecord } from "../../../domain/entities/learning-record.entity";
import { LearningRecordRepository } from "../../../domain/repositories/learning-record.repository";

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

const FIRST = new LearningRecord({
  number: 1,
  fileName: "0001-c.md",
  text: "# Ya programa en C\n",
});
const SECOND = new LearningRecord({
  number: 2,
  fileName: "0002-move.md",
  text: "# Mover un String\n",
});
const TENTH = new LearningRecord({
  number: 10,
  fileName: "0010-borrow.md",
  text: "# Prestar sin copiar\n",
});

/** `seed` puts a record in the Dojo's `learning-records/`, under its file name. */
export const learningRecordRepositoryConformance = <R>(
  layer: Layer.Layer<LearningRecordRepository | R, unknown>,
  seed: (dojoId: DojoId, record: LearningRecord) => Effect.Effect<void, never, R>,
): void => {
  describe("LearningRecordRepository", () => {
    describe("given a Dojo with records written out of order", () => {
      it.effect("should list them by number", () =>
        Effect.gen(function* () {
          // Given
          const records = yield* LearningRecordRepository;
          yield* seed(RUST, TENTH);
          yield* seed(RUST, FIRST);
          yield* seed(RUST, SECOND);

          // When
          const listed = yield* records.list(RUST);

          // Then
          expect(listed).toEqual([FIRST, SECOND, TENTH]);
        }).pipe(Effect.provide(layer)),
      );

      it.effect("should get one by its number, and none for a number no record has", () =>
        Effect.gen(function* () {
          // Given
          const records = yield* LearningRecordRepository;
          yield* seed(RUST, FIRST);
          yield* seed(RUST, TENTH);

          // When
          const found = yield* records.get(RUST, 10);

          // Then
          expect({ found, missing: yield* records.get(RUST, 2) }).toEqual({
            found: Option.some(TENTH),
            missing: Option.none(),
          });
        }).pipe(Effect.provide(layer)),
      );
    });

    describe("given a Dojo without records", () => {
      it.effect("should list none", () =>
        Effect.gen(function* () {
          // Given
          const records = yield* LearningRecordRepository;

          // When
          const listed = yield* records.list(RUST);

          // Then
          expect(listed).toEqual([]);
        }).pipe(Effect.provide(layer)),
      );
    });
  });
};
