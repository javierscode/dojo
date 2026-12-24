import type * as Api from "@dojo/api-schema";
import { DojoId } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { DateTime, Effect, Layer, Option, Ref } from "effect";
import * as DojoMother from "../../../domain/entities/dojo.mother";
import type { LessonFile } from "../../../domain/entities/lesson-file.entity";
import * as LessonFileMother from "../../../domain/entities/lesson-file.mother";
import type { LessonProgress } from "../../../domain/entities/lesson-progress.entity";
import * as LessonProgressMother from "../../../domain/entities/lesson-progress.mother";
import * as InMemoryDojoRepository from "../../repositories/dojo/in-memory-dojo.repository";
import * as InMemoryReferenceRepository from "../../repositories/files/in-memory-reference.repository";
import * as InMemoryLessonFileRepository from "../../repositories/lesson/in-memory-lesson-file.repository";
import * as InMemoryLessonProgressRepository from "../../repositories/lesson/in-memory-lesson-progress.repository";
import { getLessonController } from "./get-lesson.controller";

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

const LEN = "fn len(s: &str) -> usize { s.len() }";

describe("getLessonController", () => {
  describe("given a valid request for a published lesson", () => {
    it.effect("should give its blocks, with no quiz answers or explanations", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([LessonFileMother.create()], [LessonProgressMother.create()]);

        // When
        const response = yield* getLessonController({ dojoId: RUST, number: 1 });

        // Then
        expect(response).toEqual({
          status: 200,
          body: {
            number: 1,
            title: "Ownership and borrowing",
            objective: "Predict when a value moves and when it is borrowed.",
            duration: 15,
            primarySource: {
              title: "The Rust Book, ch. 4",
              url: "https://doc.rust-lang.org/book/ch04-00-understanding-ownership.html",
            },
            finished: false,
            blocks: [
              { _tag: "Prose", markdown: "Plain Markdown is a `prose` block, with $x^2$ in it." },
              {
                _tag: "Quiz",
                id: "w1",
                warmup: false,
                question: "What does `let b = a;` do to a `String` named `a`?",
                attempts: 1,
                options: [
                  { text: "Moves it, so `a` is invalid" },
                  { text: "Copies it, so both stay valid" },
                  { text: "Borrows it until `b` drops" },
                ],
                picks: [],
                reveal: null,
              },
              { _tag: "Code", language: "rust", code: 'fn main() { let s = String::from("hi"); }' },
              {
                _tag: "Freeform",
                id: "f1",
                warmup: false,
                mode: "code",
                language: "rust",
                prompt: "Write a function that takes a `&str` and returns its length.",
                answer: "",
                solution: null,
              },
              { _tag: "Custom", id: "order", answer: true },
            ],
            feedback: null,
          },
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a lesson with one quiz got and one untouched", () => {
    it.effect("should reveal only the quiz got, with its picks", () =>
      Effect.gen(function* () {
        // Given
        yield* seed(
          [
            LessonFileMother.create({
              text: LessonFileMother.EXAMPLE.replace("attempts: 1", "attempts: 2").replace(
                "```rust",
                [
                  "```quiz id=w2",
                  "question: Does `let n = m;` move an `i32`?",
                  "explanation: Integers are Copy.",
                  "options:",
                  "  - text: No, it copies it",
                  "    correct: true",
                  "    explanation: i32 is Copy.",
                  "  - text: Yes, it moves it",
                  "```",
                  "",
                  "```rust",
                ].join("\n"),
              ),
            }),
          ],
          [
            LessonProgressMother.create({
              quizHistory: { w1: { picks: [1, 0] } },
            }),
          ],
        );

        // When
        const response = yield* getLessonController({ dojoId: RUST, number: 1 });

        // Then
        expect(response).toEqual({
          status: 200,
          body: expect.objectContaining({
            blocks: [
              expect.objectContaining({ _tag: "Prose" }),
              {
                _tag: "Quiz",
                id: "w1",
                warmup: false,
                question: "What does `let b = a;` do to a `String` named `a`?",
                attempts: 2,
                options: [
                  { text: "Moves it, so `a` is invalid" },
                  { text: "Copies it, so both stay valid" },
                  { text: "Borrows it until `b` drops" },
                ],
                picks: [1, 0],
                reveal: {
                  correctOption: 0,
                  explanations: [{ option: 0, text: "String is not Copy, so the value moves." }],
                  explanation: null,
                },
              },
              {
                _tag: "Quiz",
                id: "w2",
                warmup: false,
                question: "Does `let n = m;` move an `i32`?",
                attempts: 1,
                options: [{ text: "No, it copies it" }, { text: "Yes, it moves it" }],
                picks: [],
                reveal: null,
              },
              expect.objectContaining({ _tag: "Code" }),
              expect.objectContaining({ _tag: "Freeform" }),
              expect.objectContaining({ _tag: "Custom" }),
            ],
          }),
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a wrong pick on a quiz republished with one attempt", () => {
    it.effect("should reveal the quiz, as it is missed", () =>
      Effect.gen(function* () {
        // Given
        yield* seed(
          [LessonFileMother.create()],
          [LessonProgressMother.create({ quizHistory: { w1: { picks: [1] } } })],
        );

        // When
        const response = yield* getLessonController({ dojoId: RUST, number: 1 });

        // Then
        expect(response).toEqual({
          status: 200,
          body: expect.objectContaining({
            blocks: expect.arrayContaining([
              expect.objectContaining({
                _tag: "Quiz",
                id: "w1",
                attempts: 1,
                picks: [1],
                reveal: expect.objectContaining({ correctOption: 0 }),
              }),
            ]),
          }),
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a freeform block answered and not revealed", () => {
    it.effect("should give the answer without the solution", () =>
      Effect.gen(function* () {
        // Given
        yield* seed(
          [LessonFileMother.create()],
          [LessonProgressMother.create({ answers: { f1: { text: LEN, revealed: false } } })],
        );

        // When
        const response = yield* getLessonController({ dojoId: RUST, number: 1 });

        // Then
        expect(freeformOf(response)).toEqual({
          _tag: "Freeform",
          id: "f1",
          warmup: false,
          mode: "code",
          language: "rust",
          prompt: "Write a function that takes a `&str` and returns its length.",
          answer: LEN,
          solution: null,
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a freeform block whose solution was revealed", () => {
    it.effect("should give the answer with the solution", () =>
      Effect.gen(function* () {
        // Given
        yield* seed(
          [LessonFileMother.create()],
          [LessonProgressMother.create({ answers: { f1: { text: LEN, revealed: true } } })],
        );

        // When
        const response = yield* getLessonController({ dojoId: RUST, number: 1 });

        // Then
        expect(freeformOf(response)).toEqual(
          expect.objectContaining({
            answer: LEN,
            solution: "```rust\nfn len(s: &str) -> usize { s.len() }\n```",
          }),
        );
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a lesson republished under a new slug, with its old file still there", () => {
    it.effect("should read the file its slug names", () =>
      Effect.gen(function* () {
        // Given
        yield* seed(
          [
            LessonFileMother.create({ fileName: "0001-moves.md", text: "half a draft" }),
            LessonFileMother.create(),
          ],
          [LessonProgressMother.create()],
        );

        // When
        const response = yield* getLessonController({ dojoId: RUST, number: 1 });

        // Then
        expect(response).toEqual({
          status: 200,
          body: expect.objectContaining({ number: 1, title: "Ownership and borrowing" }),
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a finished lesson with the tutor's feedback", () => {
    it.effect("should give each verdict and comment by block id", () =>
      Effect.gen(function* () {
        // Given
        yield* seed(
          [LessonFileMother.create()],
          [
            LessonProgressMother.create({
              finished: true,
              finishedAt: Option.some(DateTime.makeUnsafe("2026-12-20T10:00:00Z")),
              feedback: Option.some({
                items: {
                  w1: { verdict: "correct", comment: "Bien." },
                  f1: { verdict: "partial", comment: "Falta el lifetime." },
                },
                givenAt: DateTime.makeUnsafe("2026-12-20T10:05:00Z"),
              }),
            }),
          ],
        );

        // When
        const response = yield* getLessonController({ dojoId: RUST, number: 1 });

        // Then
        expect(response).toEqual({
          status: 200,
          body: expect.objectContaining({
            finished: true,
            feedback: {
              w1: { verdict: "correct", comment: "Bien." },
              f1: { verdict: "partial", comment: "Falta el lifetime." },
            },
          }),
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a lesson file not published yet", () => {
    it.effect("should fail to get it as not found", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([LessonFileMother.create()], []);

        // When
        const response = yield* getLessonController({ dojoId: RUST, number: 1 });

        // Then
        expect(response).toEqual({ status: 404, body: { _tag: "LessonNotFound" } });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given progress whose lesson file is gone", () => {
    it.effect("should fail to get it as not found", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([], [LessonProgressMother.create()]);

        // When
        const response = yield* getLessonController({ dojoId: RUST, number: 1 });

        // Then
        expect(response).toEqual({ status: 404, body: { _tag: "LessonNotFound" } });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given no such Dojo", () => {
    it.effect("should fail to get the lesson as not found", () =>
      Effect.gen(function* () {
        // When
        const response = yield* getLessonController({ dojoId: RUST, number: 1 });

        // Then
        expect(response).toEqual({ status: 404, body: { _tag: "DojoNotFound" } });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a number that isn't a lesson's", () => {
    it.effect("should fail as an invalid request", () =>
      Effect.gen(function* () {
        // When
        const response = yield* getLessonController({ dojoId: RUST, number: 0 });

        // Then
        expect(response).toEqual({ status: 400, body: { _tag: "InvalidRequest" } });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given the progress cannot be read", () => {
    it.effect("should fail as an internal error", () =>
      Effect.gen(function* () {
        // Given
        yield* InMemoryDojoRepository.InMemoryDojoStore.use((store) =>
          Ref.set(store.dojos, [DojoMother.create({ id: RUST })]),
        );

        // When
        const response = yield* getLessonController({ dojoId: RUST, number: 1 });

        // Then
        expect(response).toEqual({ status: 500, body: { _tag: "InternalError" } });
      }).pipe(
        Effect.provide(
          Layer.mergeAll(
            InMemoryDojoRepository.layer,
            InMemoryLessonFileRepository.layer,
            InMemoryLessonProgressRepository.layerFailing,
            InMemoryReferenceRepository.layer,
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
    InMemoryReferenceRepository.layer,
  );
}

const seed = Effect.fn(function* (
  lessons: ReadonlyArray<LessonFile>,
  progress: ReadonlyArray<LessonProgress>,
) {
  yield* InMemoryDojoRepository.InMemoryDojoStore.use((store) =>
    Ref.set(store.dojos, [DojoMother.create({ id: RUST })]),
  );
  yield* InMemoryLessonFileRepository.InMemoryLessonFileStore.use((store) =>
    Ref.set(store.lessons, new Map([[RUST, lessons]])),
  );
  yield* InMemoryLessonProgressRepository.InMemoryLessonProgressStore.use((store) =>
    Ref.set(store.progress, new Map([[RUST, progress]])),
  );
});

function freeformOf(response: { status: number; body: unknown }) {
  return (response.body as Api.LessonDto).blocks.find((block) => block._tag === "Freeform");
}
