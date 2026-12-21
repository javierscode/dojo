import { DojoId } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import type * as Layer from "effect/Layer";
import type { Mission } from "../../../domain/entities/mission.entity";
import { FilesRepository } from "../../../domain/repositories/files.repository";

/** What main reads in each Dojo's folder. */
export type MainState = { missions: ReadonlyMap<DojoId, Mission> };

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

const VALID: Mission = {
  kind: "valid",
  name: "Rust para firmware en ESP32",
  why: "Quiero llevar mi firmware de C a Rust.",
  successLooksLike: ["Un blinky.", "Un sensor por I2C."],
  constraints: ["5 horas por semana."],
  outOfScope: ["Bluetooth."],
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
  });
};
