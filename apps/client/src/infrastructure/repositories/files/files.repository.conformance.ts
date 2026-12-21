import { DojoId, ReferenceSlug } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import type * as Layer from "effect/Layer";
import type { LearningRecord } from "../../../domain/entities/learning-record.entity";
import type { Mission } from "../../../domain/entities/mission.entity";
import type { Reference } from "../../../domain/entities/reference.entity";
import type { Resources } from "../../../domain/entities/resources.entity";
import { FilesRepository } from "../../../domain/repositories/files.repository";

/** What main reads in each Dojo's folder. */
export type MainState = {
  missions?: ReadonlyMap<DojoId, Mission>;
  resources?: ReadonlyMap<DojoId, Resources>;
  /** Newest first, as main lists them. */
  learningRecords?: ReadonlyMap<DojoId, ReadonlyArray<LearningRecord>>;
  references?: ReadonlyMap<DojoId, ReadonlyArray<WrittenReference>>;
};

/** A reference main can read. */
export type WrittenReference = Exclude<Reference, { kind: "missing" }>;

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

const VALID: Mission = {
  kind: "valid",
  name: "Rust para firmware en ESP32",
  why: "Quiero llevar mi firmware de C a Rust.",
  successLooksLike: ["Un blinky.", "Un sensor por I2C."],
  constraints: ["5 horas por semana."],
  outOfScope: ["Bluetooth."],
};

const RESOURCES: Resources = {
  kind: "valid",
  toLearnFrom: [
    {
      title: "The Rust Book, ch. 4–10",
      url: "https://doc.rust-lang.org/book/",
      primary: true,
      note: "why it is here and how to use it.",
    },
  ],
  peopleToAsk: [
    {
      title: "Rust Embedded on Matrix",
      url: "https://matrix.to/#/#rust-embedded:matrix.org",
      primary: false,
      note: "…",
    },
  ],
  peopleToAskNote: "",
  stillMissing: "A paragraph on what the tutor couldn't find yet.",
};

const RECORDS: ReadonlyArray<LearningRecord> = [
  {
    number: 7,
    kind: "corrected",
    lesson: 2,
    title: "Asignar un String no lo copia",
    body: "Creía que `let b = a;` copiaba el String.",
    supersededBy: null,
  },
  { number: 6, kind: null, raw: "---\nkind: guessed\n---\n# Adivinó" },
  {
    number: 5,
    kind: "corrected",
    lesson: 1,
    title: "Confundía &str con String",
    body: "Pensaba que eran el mismo tipo.",
    supersededBy: 7,
  },
];

const OWNERSHIP = ReferenceSlug.make("ownership");
const GLOSSARY = ReferenceSlug.make("glossary");

const REFERENCES: ReadonlyArray<WrittenReference> = [
  { kind: "raw", slug: GLOSSARY, markdown: "Some terms." },
  { kind: "valid", slug: OWNERSHIP, title: "Ownership cheat sheet", markdown: "Any Markdown." },
];

export const filesRepositoryConformance = (
  given: (main: MainState) => Layer.Layer<FilesRepository>,
): void => {
  describe("FilesRepository", () => {
    describe("given a mission that meets its contract", () => {
      it.effect("should read its parts", () =>
        Effect.gen(function* () {
          // Given
          const files = yield* FilesRepository;

          // When
          const mission = yield* files.mission(RUST);

          // Then
          expect(mission).toEqual(VALID);
        }).pipe(Effect.provide(given({ missions: new Map([[RUST, VALID]]) }))),
      );
    });

    describe("given a mission that breaks its contract", () => {
      it.effect("should read it as the tutor wrote it", () =>
        Effect.gen(function* () {
          // Given
          const files = yield* FilesRepository;

          // When
          const mission = yield* files.mission(RUST);

          // Then
          expect(mission).toEqual({ kind: "raw", markdown: "# Draft\nSome text" });
        }).pipe(
          Effect.provide(
            given({ missions: new Map([[RUST, { kind: "raw", markdown: "# Draft\nSome text" }]]) }),
          ),
        ),
      );
    });

    describe("given a Dojo with no mission yet", () => {
      it.effect("should read it as missing", () =>
        Effect.gen(function* () {
          // Given
          const files = yield* FilesRepository;

          // When
          const mission = yield* files.mission(RUST);

          // Then
          expect(mission).toEqual({ kind: "missing" });
        }).pipe(Effect.provide(given({ missions: new Map() }))),
      );
    });

    describe("given resources that meet their contract", () => {
      it.effect("should read their groups", () =>
        Effect.gen(function* () {
          // Given
          const files = yield* FilesRepository;

          // When
          const resources = yield* files.resources(RUST);

          // Then
          expect(resources).toEqual(RESOURCES);
        }).pipe(Effect.provide(given({ resources: new Map([[RUST, RESOURCES]]) }))),
      );
    });

    describe("given resources that break their contract", () => {
      it.effect("should read them as the tutor wrote them", () =>
        Effect.gen(function* () {
          // Given
          const files = yield* FilesRepository;

          // When
          const resources = yield* files.resources(RUST);

          // Then
          expect(resources).toEqual({ kind: "raw", markdown: "# Resources\nSome links" });
        }).pipe(
          Effect.provide(
            given({
              resources: new Map([[RUST, { kind: "raw", markdown: "# Resources\nSome links" }]]),
            }),
          ),
        ),
      );
    });

    describe("given a Dojo with no resources yet", () => {
      it.effect("should read them as missing", () =>
        Effect.gen(function* () {
          // Given
          const files = yield* FilesRepository;

          // When
          const resources = yield* files.resources(RUST);

          // Then
          expect(resources).toEqual({ kind: "missing" });
        }).pipe(Effect.provide(given({}))),
      );
    });

    describe("given learning records", () => {
      it.effect("should list them as main does, newest first", () =>
        Effect.gen(function* () {
          // Given
          const files = yield* FilesRepository;

          // When
          const records = yield* files.learningRecords(RUST);

          // Then
          expect(records).toEqual(RECORDS);
        }).pipe(Effect.provide(given({ learningRecords: new Map([[RUST, RECORDS]]) }))),
      );
    });

    describe("given a Dojo with no learning records yet", () => {
      it.effect("should list none", () =>
        Effect.gen(function* () {
          // Given
          const files = yield* FilesRepository;

          // When
          const records = yield* files.learningRecords(RUST);

          // Then
          expect(records).toEqual([]);
        }).pipe(Effect.provide(given({}))),
      );
    });

    describe("given references", () => {
      it.effect("should list each by its slug and title", () =>
        Effect.gen(function* () {
          // Given
          const files = yield* FilesRepository;

          // When
          const references = yield* files.references(RUST);

          // Then
          expect(references).toEqual([
            { slug: "glossary", title: null },
            { slug: "ownership", title: "Ownership cheat sheet" },
          ]);
        }).pipe(Effect.provide(given({ references: new Map([[RUST, REFERENCES]]) }))),
      );

      it.effect("should read one by its slug", () =>
        Effect.gen(function* () {
          // Given
          const files = yield* FilesRepository;

          // When
          const reference = yield* files.reference(RUST, OWNERSHIP);

          // Then
          expect(reference).toEqual({
            kind: "valid",
            slug: "ownership",
            title: "Ownership cheat sheet",
            markdown: "Any Markdown.",
          });
        }).pipe(Effect.provide(given({ references: new Map([[RUST, REFERENCES]]) }))),
      );

      it.effect("should read a slug no reference has as missing", () =>
        Effect.gen(function* () {
          // Given
          const files = yield* FilesRepository;

          // When
          const reference = yield* files.reference(RUST, ReferenceSlug.make("borrowing"));

          // Then
          expect(reference).toEqual({ kind: "missing" });
        }).pipe(Effect.provide(given({ references: new Map([[RUST, REFERENCES]]) }))),
      );
    });

    describe("given a Dojo with no references yet", () => {
      it.effect("should list none", () =>
        Effect.gen(function* () {
          // Given
          const files = yield* FilesRepository;

          // When
          const references = yield* files.references(RUST);

          // Then
          expect(references).toEqual([]);
        }).pipe(Effect.provide(given({}))),
      );
    });
  });
};
