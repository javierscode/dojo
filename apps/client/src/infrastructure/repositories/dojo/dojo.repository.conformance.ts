import { DojoId, DojoTopic } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import type * as Layer from "effect/Layer";
import { Dojo } from "../../../domain/entities/dojo.entity";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";

/** What main holds: its Dojos, newest first. */
export type MainState = { dojos: ReadonlyArray<Dojo> };

const RUST = new Dojo({
  id: DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f"),
  name: "Rust para firmware",
  phase: "planning",
  turn: "learner",
});

const BREAD = new Dojo({
  id: DojoId.make("9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d"),
  name: "pan de masa madre",
  phase: "planning",
  turn: "tutor",
});

export const dojoRepositoryConformance = (
  given: (main: MainState) => Layer.Layer<DojoRepository>,
): void => {
  describe("DojoRepository", () => {
    describe("given no Dojos", () => {
      it.effect("should list none", () =>
        Effect.gen(function* () {
          // Given
          const dojos = yield* DojoRepository;

          // When
          const listed = yield* dojos.list;

          // Then
          expect(listed).toEqual([]);
        }).pipe(Effect.provide(given({ dojos: [] }))),
      );
    });

    describe("given Dojos in main", () => {
      it.effect("should list them in main's order", () =>
        Effect.gen(function* () {
          // Given
          const dojos = yield* DojoRepository;

          // When
          const listed = yield* dojos.list;

          // Then
          expect(listed).toEqual([BREAD, RUST]);
        }).pipe(Effect.provide(given({ dojos: [BREAD, RUST] }))),
      );
    });

    describe("given a topic", () => {
      it.effect("should create a Dojo named by it, with its tutor working, listed first", () =>
        Effect.gen(function* () {
          // Given
          const dojos = yield* DojoRepository;

          // When
          const created = yield* dojos.create({ topic: DojoTopic.make("Sourdough") });

          // Then
          const expected = new Dojo({
            id: created.id,
            name: "Sourdough",
            phase: "planning",
            turn: "tutor",
          });
          expect({ created, after: yield* dojos.list }).toEqual({
            created: expected,
            after: [expected, RUST],
          });
        }).pipe(Effect.provide(given({ dojos: [RUST] }))),
      );
    });
  });
};
