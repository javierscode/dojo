import { DojoId, LessonNumber } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Effect, Layer, Option, Ref } from "effect";
import { type Dojo, LiveSession } from "../../../domain/entities/dojo.entity";
import * as DojoMother from "../../../domain/entities/dojo.mother";
import type { LessonFile } from "../../../domain/entities/lesson-file.entity";
import * as LessonFileMother from "../../../domain/entities/lesson-file.mother";
import type { LessonProgress } from "../../../domain/entities/lesson-progress.entity";
import * as LessonProgressMother from "../../../domain/entities/lesson-progress.mother";
import * as LessonProposalMother from "../../../domain/entities/lesson-proposal.mother";
import { SessionId } from "../../../domain/value-objects/session-id.vo";
import * as InMemoryDojoRepository from "../../repositories/dojo/in-memory-dojo.repository";
import * as InMemoryLessonFileRepository from "../../repositories/lesson/in-memory-lesson-file.repository";
import * as InMemoryLessonProgressRepository from "../../repositories/lesson/in-memory-lesson-progress.repository";
import { listLessonsController } from "./list-lessons.controller";

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

// Not the session that published LessonProgressMother's lesson.
const LATER_SESSION = new LiveSession({
  id: SessionId.make("7d1e9a2b-3c4f-4e5a-8b6c-9d0e1f2a3b4c"),
  nativeId: Option.none(),
});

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
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a Dojo with a published lesson and the next proposed", () => {
    it.effect("should list both by number, the published one by its frontmatter", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([
          DojoMother.create({
            id: RUST,
            proposal: Option.some(
              LessonProposalMother.create({
                number: LessonNumber.make(2),
                title: "Borrowing",
                warmup: Option.some("Moves."),
              }),
            ),
          }),
        ]);
        yield* seedLessons([
          LessonFileMother.create(),
          LessonFileMother.create({ number: LessonNumber.make(2), fileName: "0002-draft.md" }),
        ]);
        yield* seedProgress([LessonProgressMother.create()]);

        // When
        const response = yield* listLessonsController({ dojoId: RUST });

        // Then
        expect(response).toEqual({
          status: 200,
          body: [
            {
              number: 1,
              status: "published",
              title: "Ownership and borrowing",
              objective: "Predict when a value moves and when it is borrowed.",
              duration: 15,
              warmup: null,
            },
            {
              number: 2,
              status: "proposed",
              title: "Borrowing",
              objective: "Predict moves",
              duration: 15,
              warmup: "Moves.",
            },
          ],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a lesson republished under a new slug, with its old file still there", () => {
    it.effect("should list it by the frontmatter of the file its slug names", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([DojoMother.create({ id: RUST })]);
        yield* seedLessons([
          LessonFileMother.create({ fileName: "0001-moves.md", text: "half a draft" }),
          LessonFileMother.create(),
        ]);
        yield* seedProgress([LessonProgressMother.create()]);

        // When
        const response = yield* listLessonsController({ dojoId: RUST });

        // Then
        expect(response).toEqual({
          status: 200,
          body: [
            {
              number: 1,
              status: "published",
              title: "Ownership and borrowing",
              objective: "Predict when a value moves and when it is borrowed.",
              duration: 15,
              warmup: null,
            },
          ],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a later session that has proposed nothing yet", () => {
    it.effect("should list the lesson after the last published as being agreed", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([DojoMother.create({ id: RUST, liveSession: Option.some(LATER_SESSION) })]);
        yield* seedLessons([LessonFileMother.create()]);
        yield* seedProgress([LessonProgressMother.create()]);

        // When
        const response = yield* listLessonsController({ dojoId: RUST });

        // Then
        expect(response).toEqual({
          status: 200,
          body: [
            {
              number: 1,
              status: "published",
              title: "Ownership and borrowing",
              objective: "Predict when a value moves and when it is borrowed.",
              duration: 15,
              warmup: null,
            },
            { number: 2, status: "agreeing" },
          ],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a later session that proposed its lesson", () => {
    it.effect("should list the proposal in its place", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([
          DojoMother.create({
            id: RUST,
            liveSession: Option.some(LATER_SESSION),
            proposal: Option.some(
              LessonProposalMother.create({
                number: LessonNumber.make(2),
                warmup: Option.some("Moves."),
              }),
            ),
          }),
        ]);
        yield* seedProgress([LessonProgressMother.create()]);

        // When
        const response = yield* listLessonsController({ dojoId: RUST });

        // Then
        const body = response.body as ReadonlyArray<{ number: number; status: string }>;
        expect(body.map(({ number, status }) => ({ number, status }))).toEqual([
          { number: 1, status: "published" },
          { number: 2, status: "proposed" },
        ]);
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a first session that has proposed nothing yet", () => {
    it.effect("should list no lessons", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([DojoMother.create({ id: RUST, liveSession: Option.some(LATER_SESSION) })]);

        // When
        const response = yield* listLessonsController({ dojoId: RUST });

        // Then
        expect(response).toEqual({ status: 200, body: [] });
      }).pipe(Effect.provide(fakes())),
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
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given no such Dojo", () => {
    it.effect("should fail to list its lessons as not found", () =>
      Effect.gen(function* () {
        // When
        const response = yield* listLessonsController({ dojoId: RUST });

        // Then
        expect(response).toEqual({ status: 404, body: { _tag: "DojoNotFound" } });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given an id that isn't a Dojo's", () => {
    it.effect("should fail to list as an invalid request", () =>
      Effect.gen(function* () {
        // When
        const response = yield* listLessonsController({ dojoId: "../etc" });

        // Then
        expect(response).toEqual({ status: 400, body: { _tag: "InvalidRequest" } });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given the Dojos cannot be read", () => {
    it.effect("should fail to list as an internal error", () =>
      Effect.gen(function* () {
        // When
        const response = yield* listLessonsController({ dojoId: RUST });

        // Then
        expect(response).toEqual({ status: 500, body: { _tag: "InternalError" } });
      }).pipe(
        Effect.provide(
          Layer.mergeAll(
            InMemoryDojoRepository.layerFailing,
            InMemoryLessonFileRepository.layer,
            InMemoryLessonProgressRepository.layer,
          ),
        ),
      ),
    );
  });
});

function fakes() {
  return Layer.mergeAll(
    InMemoryDojoRepository.layer,
    InMemoryLessonFileRepository.layer,
    InMemoryLessonProgressRepository.layer,
  );
}

const seedLessons = (lessons: ReadonlyArray<LessonFile>) =>
  InMemoryLessonFileRepository.InMemoryLessonFileStore.use((store) =>
    Ref.set(store.lessons, new Map([[RUST, lessons]])),
  );

const seedProgress = (progress: ReadonlyArray<LessonProgress>) =>
  InMemoryLessonProgressRepository.InMemoryLessonProgressStore.use((store) =>
    Ref.set(store.progress, new Map([[RUST, progress]])),
  );

const seed = Effect.fn(function* (dojos: ReadonlyArray<Dojo>) {
  const store = yield* InMemoryDojoRepository.InMemoryDojoStore;
  yield* Ref.set(store.dojos, dojos);
});
