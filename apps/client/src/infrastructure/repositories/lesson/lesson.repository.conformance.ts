import { DojoId, LessonNumber, WebUrl } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import type * as Layer from "effect/Layer";
import type { Lesson } from "../../../domain/entities/lesson.entity";
import type { LessonSummary } from "../../../domain/entities/lesson-summary.entity";
import { LessonNotFoundException } from "../../../domain/exceptions/lesson-not-found.exception";
import { LessonRepository } from "../../../domain/repositories/lesson.repository";

/** Each Dojo's lessons as main lists them, and its published lessons in full. */
export type MainState = {
  lessons?: ReadonlyMap<DojoId, ReadonlyArray<LessonSummary>>;
  published?: ReadonlyMap<DojoId, ReadonlyArray<Lesson>>;
};

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");
const BREAD = DojoId.make("9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d");

const PROPOSED: LessonSummary = {
  number: LessonNumber.make(1),
  status: "proposed",
  title: "Ownership",
  objective: "Predict moves",
  duration: 15,
  warmup: null,
};

const OWNERSHIP: Lesson = {
  number: LessonNumber.make(1),
  title: "Ownership and borrowing",
  objective: "Predict when a value moves and when it is borrowed.",
  duration: 15,
  primarySource: {
    title: "The Rust Book, ch. 4",
    url: WebUrl.make("https://doc.rust-lang.org/book/ch04-00-understanding-ownership.html"),
  },
  finished: false,
  blocks: [
    { _tag: "Prose", markdown: "Plain Markdown." },
    { _tag: "Code", language: "rust", code: "fn main() {}" },
    {
      _tag: "Quiz",
      id: "w1",
      warmup: true,
      question: "What does `let b = a;` do?",
      attempts: 2,
      options: [{ text: "Moves it" }, { text: "Copies it" }],
    },
    {
      _tag: "Freeform",
      id: "f1",
      warmup: false,
      mode: "code",
      language: "rust",
      prompt: "Write `len`.",
    },
    { _tag: "Custom", id: "order", answer: true },
  ],
};

export const lessonRepositoryConformance = (
  layer: (main: MainState) => Layer.Layer<LessonRepository, unknown>,
): void => {
  describe("LessonRepository", () => {
    describe("given a Dojo with a proposed lesson", () => {
      it.effect("should list it", () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonRepository;

          // When
          const listed = yield* lessons.list(RUST);

          // Then
          expect(listed).toEqual([PROPOSED]);
        }).pipe(Effect.provide(layer({ lessons: new Map([[RUST, [PROPOSED]]]) }))),
      );
    });

    describe("given a Dojo with no lessons", () => {
      it.effect("should list none", () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonRepository;

          // When
          const listed = yield* lessons.list(BREAD);

          // Then
          expect(listed).toEqual([]);
        }).pipe(Effect.provide(layer({ lessons: new Map([[RUST, [PROPOSED]]]) }))),
      );
    });

    describe("given a published lesson", () => {
      it.effect("should get it", () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonRepository;

          // When
          const lesson = yield* lessons.get(RUST, LessonNumber.make(1));

          // Then
          expect(lesson).toEqual(OWNERSHIP);
        }).pipe(Effect.provide(layer({ published: new Map([[RUST, [OWNERSHIP]]]) }))),
      );
    });

    describe("given no published lesson by that number", () => {
      it.effect("should fail to get it as not found", () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonRepository;

          // When
          const error = yield* Effect.flip(lessons.get(RUST, LessonNumber.make(2)));

          // Then
          expect(error).toEqual(new LessonNotFoundException());
        }).pipe(Effect.provide(layer({ published: new Map([[RUST, [OWNERSHIP]]]) }))),
      );
    });
  });
};
