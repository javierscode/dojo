import { DojoId, LessonNumber } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Effect, Layer, Option, Ref, SubscriptionRef } from "effect";
import { type Dojo, LiveSession } from "../../../domain/entities/dojo.entity";
import * as DojoMother from "../../../domain/entities/dojo.mother";
import type { LessonProgress } from "../../../domain/entities/lesson-progress.entity";
import * as LessonProgressMother from "../../../domain/entities/lesson-progress.mother";
import * as LessonProposalMother from "../../../domain/entities/lesson-proposal.mother";
import { SessionId } from "../../../domain/value-objects/session-id.vo";
import * as InMemoryClientEventRepository from "../../repositories/client-event/in-memory-client-event.repository";
import * as InMemoryDojoRepository from "../../repositories/dojo/in-memory-dojo.repository";
import * as InMemoryLessonProgressRepository from "../../repositories/lesson/in-memory-lesson-progress.repository";
import { proposeLessonController } from "./propose-lesson.controller";

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

const SAVED =
  "Proposal saved. Agree it with the learner in the chat, then write the lesson and call publish_lesson.";

const LESSON_1 = LessonProgressMother.create();

const SESSION_1 = new LiveSession({ id: LESSON_1.sessionId, nativeId: Option.none() });

const SESSION_2 = new LiveSession({
  id: SessionId.make("7d2e9a4b-1c3f-4e5d-8a6b-2c3d4e5f6a7b"),
  nativeId: Option.none(),
});

describe("proposeLessonController", () => {
  describe("given a valid request in a Dojo with no lessons", () => {
    it.effect("should save it as lesson 1 and tell the client", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([DojoMother.create({ id: RUST })], []);

        // When
        const result = yield* proposeLessonController(
          { title: "Ownership", objective: "Predict moves", duration: 15 },
          RUST,
        );

        // Then
        expect(result).toEqual({ text: SAVED, isError: false });
        expect(yield* sideEffects()).toEqual({
          dojos: [
            DojoMother.create({ id: RUST, proposal: Option.some(LessonProposalMother.create()) }),
          ],
          published: [
            { topic: "dojo", event: { _tag: "LessonProposed", dojoId: RUST, number: 1 } },
          ],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a Dojo with a proposal already", () => {
    it.effect("should replace it", () =>
      Effect.gen(function* () {
        // Given
        yield* seed(
          [DojoMother.create({ id: RUST, proposal: Option.some(LessonProposalMother.create()) })],
          [],
        );

        // When
        const result = yield* proposeLessonController(
          { title: "Borrowing", objective: "Lend without moving", duration: 20 },
          RUST,
        );

        // Then
        expect(result).toEqual({ text: SAVED, isError: false });
        expect((yield* sideEffects()).dojos).toEqual([
          DojoMother.create({
            id: RUST,
            proposal: Option.some(
              LessonProposalMother.create({
                title: "Borrowing",
                objective: "Lend without moving",
                duration: 20,
              }),
            ),
          }),
        ]);
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a Dojo with lesson 1 published in an earlier session", () => {
    it.effect("should save a proposal with its warm-up as lesson 2", () =>
      Effect.gen(function* () {
        // Given
        yield* seed(
          [DojoMother.create({ id: RUST, liveSession: Option.some(SESSION_2) })],
          [LESSON_1],
        );

        // When
        const result = yield* proposeLessonController(
          {
            title: "Borrowing",
            objective: "Lend without moving",
            duration: 20,
            warmup: "Moves, the question missed last time.",
          },
          RUST,
        );

        // Then
        expect(result).toEqual({ text: SAVED, isError: false });
        expect(yield* sideEffects()).toEqual({
          dojos: [
            DojoMother.create({
              id: RUST,
              liveSession: Option.some(SESSION_2),
              proposal: Option.some(
                LessonProposalMother.create({
                  number: LessonNumber.make(2),
                  title: "Borrowing",
                  objective: "Lend without moving",
                  duration: 20,
                  warmup: Option.some("Moves, the question missed last time."),
                }),
              ),
            }),
          ],
          published: [
            { topic: "dojo", event: { _tag: "LessonProposed", dojoId: RUST, number: 2 } },
          ],
        });
      }).pipe(Effect.provide(fakes())),
    );

    it.effect("should fail to save a proposal without a warm-up, keeping the one before", () =>
      Effect.gen(function* () {
        // Given
        const before = DojoMother.create({
          id: RUST,
          proposal: Option.some(
            LessonProposalMother.create({
              number: LessonNumber.make(2),
              warmup: Option.some("Moves."),
            }),
          ),
        });
        yield* seed([before], [LESSON_1]);

        // When
        const result = yield* proposeLessonController(
          { title: "Borrowing", objective: "Lend without moving", duration: 20 },
          RUST,
        );

        // Then
        expect(result).toEqual({
          text: "warmup is required: say in a sentence what the warm-up covers.",
          isError: true,
        });
        expect(yield* sideEffects()).toEqual({ dojos: [before], published: [] });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a Dojo with lesson 1 published in the live session", () => {
    it.effect("should fail, saying the next lesson is agreed in a new session", () =>
      Effect.gen(function* () {
        // Given
        const before = DojoMother.create({ id: RUST, liveSession: Option.some(SESSION_1) });
        yield* seed([before], [LESSON_1]);

        // When
        const result = yield* proposeLessonController(
          {
            title: "Borrowing",
            objective: "Lend without moving",
            duration: 20,
            warmup: "Moves, the question missed last time.",
          },
          RUST,
        );

        // Then
        expect(result).toEqual({
          text: "This session already published lesson 1, and a session teaches one lesson. The next lesson is proposed and agreed in a new session.",
          isError: true,
        });
        expect(yield* sideEffects()).toEqual({ dojos: [before], published: [] });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given an empty title", () => {
    it.effect("should fail, naming the title", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([DojoMother.create({ id: RUST })], []);

        // When
        const result = yield* proposeLessonController(
          { title: "", objective: "x", duration: 15 },
          RUST,
        );

        // Then
        expect(result).toEqual({
          text: "propose_lesson's input is invalid. Fix it and call it again.\ntitle: Expected a value with a length of at least 1",
          isError: true,
        });
        expect(yield* sideEffects()).toEqual({
          dojos: [DojoMother.create({ id: RUST })],
          published: [],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a Dojo that is no longer stored", () => {
    it.effect("should fail to save the proposal", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([], []);

        // When
        const result = yield* proposeLessonController(
          { title: "Ownership", objective: "Predict moves", duration: 15 },
          RUST,
        );

        // Then
        expect(result).toEqual({ text: "This Dojo no longer exists.", isError: true });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given the Dojos cannot be read", () => {
    it.effect("should fail to save the proposal, asking to call again", () =>
      Effect.gen(function* () {
        // When
        const result = yield* proposeLessonController(
          { title: "Ownership", objective: "Predict moves", duration: 15 },
          RUST,
        );

        // Then
        expect(result).toEqual({
          text: "The app couldn't save the proposal. Call propose_lesson again.",
          isError: true,
        });
      }).pipe(
        Effect.provide(
          Layer.mergeAll(
            InMemoryDojoRepository.layerFailing,
            InMemoryLessonProgressRepository.layer,
            InMemoryClientEventRepository.layer,
          ),
        ),
      ),
    );
  });
});

function fakes() {
  return Layer.mergeAll(
    InMemoryDojoRepository.layer,
    InMemoryLessonProgressRepository.layer,
    InMemoryClientEventRepository.layer,
  );
}

const seed = Effect.fn(function* (
  dojos: ReadonlyArray<Dojo>,
  published: ReadonlyArray<LessonProgress>,
) {
  const dojoStore = yield* InMemoryDojoRepository.InMemoryDojoStore;
  const progressStore = yield* InMemoryLessonProgressRepository.InMemoryLessonProgressStore;
  yield* Ref.set(dojoStore.dojos, dojos);
  yield* Ref.set(progressStore.progress, new Map([[RUST, published]]));
});

const sideEffects = Effect.fn(function* () {
  const dojos = yield* InMemoryDojoRepository.InMemoryDojoStore;
  const events = yield* InMemoryClientEventRepository.InMemoryClientEventStore;
  return {
    dojos: yield* Ref.get(dojos.dojos),
    published: yield* SubscriptionRef.get(events.published),
  };
});
