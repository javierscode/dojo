import { DojoId, LessonNumber } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Effect, Option, Ref } from "effect";
import type { Dojo } from "../../../domain/entities/dojo.entity";
import * as DojoMother from "../../../domain/entities/dojo.mother";
import * as LessonProposalMother from "../../../domain/entities/lesson-proposal.mother";
import * as InMemoryDojoRepository from "../../repositories/dojo/in-memory-dojo.repository";
import { listLessonsController } from "./list-lessons.controller";

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

describe("listLessonsController", () => {
  describe("given a Dojo with a proposal", () => {
    it.effect("should list it as proposed, with its warm-up", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([
          DojoMother.create({
            id: RUST,
            proposal: Option.some(
              LessonProposalMother.create({
                number: LessonNumber.make(2),
                warmup: Option.some("Moves."),
              }),
            ),
          }),
        ]);

        // When
        const response = yield* listLessonsController({ dojoId: RUST });

        // Then
        expect(response).toEqual({
          status: 200,
          body: [
            {
              number: 2,
              status: "proposed",
              title: "Ownership",
              objective: "Predict moves",
              duration: 15,
              warmup: "Moves.",
            },
          ],
        });
      }).pipe(Effect.provide(InMemoryDojoRepository.layer)),
    );
  });

  describe("given a Dojo with no proposal", () => {
    it.effect("should list no lessons", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([DojoMother.create({ id: RUST })]);

        // When
        const response = yield* listLessonsController({ dojoId: RUST });

        // Then
        expect(response).toEqual({ status: 200, body: [] });
      }).pipe(Effect.provide(InMemoryDojoRepository.layer)),
    );
  });

  describe("given no such Dojo", () => {
    it.effect("should fail to list its lessons as not found", () =>
      Effect.gen(function* () {
        // When
        const response = yield* listLessonsController({ dojoId: RUST });

        // Then
        expect(response).toEqual({ status: 404, body: { _tag: "DojoNotFound" } });
      }).pipe(Effect.provide(InMemoryDojoRepository.layer)),
    );
  });

  describe("given an id that isn't a Dojo's", () => {
    it.effect("should fail to list as an invalid request", () =>
      Effect.gen(function* () {
        // When
        const response = yield* listLessonsController({ dojoId: "../etc" });

        // Then
        expect(response).toEqual({ status: 400, body: { _tag: "InvalidRequest" } });
      }).pipe(Effect.provide(InMemoryDojoRepository.layer)),
    );
  });

  describe("given the Dojos cannot be read", () => {
    it.effect("should fail to list as an internal error", () =>
      Effect.gen(function* () {
        // When
        const response = yield* listLessonsController({ dojoId: RUST });

        // Then
        expect(response).toEqual({ status: 500, body: { _tag: "InternalError" } });
      }).pipe(Effect.provide(InMemoryDojoRepository.layerFailing)),
    );
  });
});

const seed = Effect.fn(function* (dojos: ReadonlyArray<Dojo>) {
  const store = yield* InMemoryDojoRepository.InMemoryDojoStore;
  yield* Ref.set(store.dojos, dojos);
});
