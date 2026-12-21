import { DojoId } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import type * as Layer from "effect/Layer";
import type { Mission } from "../../../domain/entities/mission.entity";
import type { Resources } from "../../../domain/entities/resources.entity";
import { FilesRepository } from "../../../domain/repositories/files.repository";

/** What main reads in each Dojo's folder. */
export type MainState = {
  missions?: ReadonlyMap<DojoId, Mission>;
  resources?: ReadonlyMap<DojoId, Resources>;
};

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
  stillMissing: "A paragraph on what the tutor couldn't find yet.",
};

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
  });
};
