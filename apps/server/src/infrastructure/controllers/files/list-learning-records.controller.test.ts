import { DojoId } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Effect, Layer, Ref } from "effect";
import * as DojoMother from "@/domain/entities/dojo.mother";
import { LearningRecord } from "@/domain/entities/learning-record.entity";
import * as InMemoryDojoRepository from "@/infrastructure/repositories/dojo/in-memory-dojo.repository";
import * as InMemoryLearningRecordRepository from "@/infrastructure/repositories/files/in-memory-learning-record.repository";
import { listLearningRecordsController } from "./list-learning-records.controller";

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

const FIVE = [
  "---",
  "kind: corrected",
  "lesson: 1",
  "---",
  "# Confundía &str con String",
  "Pensaba que eran el mismo tipo con distinta sintaxis.",
  "",
].join("\n");

const SEVEN = [
  "---",
  "kind: corrected",
  "lesson: 2",
  "supersedes: 5",
  "---",
  "# Asignar un String no lo copia",
  "Creía que `let b = a;` copiaba el String.",
  "",
].join("\n");

const GUESSED = ["---", "kind: guessed", "---", "# Adivinó", "Sin más.", ""].join("\n");

describe("listLearningRecordsController", () => {
  describe("given records, one superseding another", () => {
    it.effect("should list them newest first, with what superseded each", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([
          new LearningRecord({ number: 5, fileName: "0005-str-y-string.md", text: FIVE }),
          new LearningRecord({ number: 7, fileName: "0007-asignar-un-string.md", text: SEVEN }),
        ]);

        // When
        const response = yield* listLearningRecordsController({ dojoId: RUST });

        // Then
        expect(response).toEqual({
          status: 200,
          body: [
            {
              number: 7,
              kind: "corrected",
              lesson: 2,
              title: "Asignar un String no lo copia",
              body: "Creía que `let b = a;` copiaba el String.",
              supersededBy: null,
            },
            {
              number: 5,
              kind: "corrected",
              lesson: 1,
              title: "Confundía &str con String",
              body: "Pensaba que eran el mismo tipo con distinta sintaxis.",
              supersededBy: 7,
            },
          ],
        });
      }).pipe(Effect.provide(fakes())),
    );

    it.effect("should name the highest-numbered record that superseded one", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([
          new LearningRecord({ number: 5, fileName: "0005-str-y-string.md", text: FIVE }),
          new LearningRecord({ number: 7, fileName: "0007-asignar-un-string.md", text: SEVEN }),
          new LearningRecord({
            number: 9,
            fileName: "0009-otra-vez.md",
            text: SEVEN.replace("lesson: 2", "lesson: 3"),
          }),
        ]);

        // When
        const response = yield* listLearningRecordsController({ dojoId: RUST });

        // Then
        expect(supersededBy(response.body)).toEqual({ 9: null, 7: null, 5: 9 });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a record that breaks its contract", () => {
    it.effect("should list it as the tutor wrote it", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([
          new LearningRecord({ number: 3, fileName: "0003-adivino.md", text: GUESSED }),
        ]);

        // When
        const response = yield* listLearningRecordsController({ dojoId: RUST });

        // Then
        expect(response).toEqual({
          status: 200,
          body: [{ number: 3, kind: null, raw: GUESSED }],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a Dojo with no records yet", () => {
    it.effect("should list none", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([]);

        // When
        const response = yield* listLearningRecordsController({ dojoId: RUST });

        // Then
        expect(response).toEqual({ status: 200, body: [] });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given an unknown Dojo", () => {
    it.effect("should fail to list them", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = "9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d";

        // When
        const response = yield* listLearningRecordsController({ dojoId });

        // Then
        expect(response).toEqual({ status: 404, body: { _tag: "DojoNotFound" } });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a Dojo id that is not one", () => {
    it.effect("should fail to list them", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = "../rust";

        // When
        const response = yield* listLearningRecordsController({ dojoId });

        // Then
        expect(response).toEqual({ status: 400, body: { _tag: "InvalidRequest" } });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given the records cannot be read", () => {
    it.effect("should fail to list them", () =>
      Effect.gen(function* () {
        // Given
        yield* seedDojo();

        // When
        const response = yield* listLearningRecordsController({ dojoId: RUST });

        // Then
        expect(response).toEqual({ status: 500, body: { _tag: "InternalError" } });
      }).pipe(
        Effect.provide(
          Layer.mergeAll(
            InMemoryDojoRepository.layer,
            InMemoryLearningRecordRepository.layerFailing,
          ),
        ),
      ),
    );
  });
});

// Each listed record's number, with the number of the record that superseded it.
function supersededBy(body: unknown) {
  return Object.fromEntries(
    (body as ReadonlyArray<{ number: number; supersededBy: number | null }>).map((record) => [
      record.number,
      record.supersededBy,
    ]),
  );
}

function fakes() {
  return Layer.mergeAll(InMemoryDojoRepository.layer, InMemoryLearningRecordRepository.layer);
}

const seedDojo = Effect.fn(function* () {
  const dojos = yield* InMemoryDojoRepository.InMemoryDojoStore;
  yield* Ref.set(dojos.dojos, [DojoMother.create({ id: RUST })]);
});

const seed = Effect.fn(function* (records: ReadonlyArray<LearningRecord>) {
  yield* seedDojo();
  const store = yield* InMemoryLearningRecordRepository.InMemoryLearningRecordStore;
  yield* Ref.set(store.records, new Map([[RUST, records]]));
});
