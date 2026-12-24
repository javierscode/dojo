import type * as Api from "@dojo/api-schema";
import { DojoId, QueuedMessageId, Seq, SessionId } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { DateTime, Effect, Layer, Option, Ref } from "effect";
import * as DojoMother from "@/domain/entities/dojo.mother";
import { LiveSession } from "@/domain/entities/dojo.entity";
import { LearningRecord } from "@/domain/entities/learning-record.entity";
import type { LessonFile } from "@/domain/entities/lesson-file.entity";
import * as LessonFileMother from "@/domain/entities/lesson-file.mother";
import type { LessonProgress } from "@/domain/entities/lesson-progress.entity";
import * as LessonProgressMother from "@/domain/entities/lesson-progress.mother";
import { TranscriptEntry } from "@/domain/entities/transcript-entry.entity";
import * as InMemoryDojoRepository from "@/infrastructure/repositories/dojo/in-memory-dojo.repository";
import * as InMemoryLearningRecordRepository from "@/infrastructure/repositories/files/in-memory-learning-record.repository";
import * as InMemoryReferenceRepository from "@/infrastructure/repositories/files/in-memory-reference.repository";
import * as InMemoryLessonFileRepository from "@/infrastructure/repositories/lesson/in-memory-lesson-file.repository";
import * as InMemoryLessonProgressRepository from "@/infrastructure/repositories/lesson/in-memory-lesson-progress.repository";
import * as InMemoryTranscriptRepository from "@/infrastructure/repositories/transcript/in-memory-transcript.repository";
import { getLessonController } from "./get-lesson.controller";

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

const LEN = "fn len(s: &str) -> usize { s.len() }";

const S1 = SessionId.make("5b8f7c1e-2d3a-4b6c-9e8f-1a2b3c4d5e6f");

const S2 = SessionId.make("6c9a8d2f-3e4b-4c7d-8f9a-2b3c4d5e6f7a");

const THANKS = QueuedMessageId.make("7d0b9e3a-4f5c-4d8e-9a0b-3c4d5e6f7a8b");

const REVIEWED = LessonProgressMother.create({
  sessionId: S1,
  finished: true,
  finishedAt: Option.some(DateTime.makeUnsafe("2026-12-20T10:00:00Z")),
  feedback: Option.some({
    items: { w1: { verdict: "correct", comment: "Bien." } },
    givenAt: DateTime.makeUnsafe("2026-12-20T10:02:00Z"),
  }),
});

// The tutor comments before its review, then gives feedback at 10:02 and saves a record.
const REVIEW = [
  entry(1, "2026-12-20T10:01:00Z", { _tag: "TutorTextDelta", text: "Reviso tus respuestas." }),
  entry(2, "2026-12-20T10:01:30Z", {
    _tag: "ToolActivity",
    id: "t1",
    label: "Reviewing your answers",
    status: "running",
  }),
  entry(3, "2026-12-20T10:02:00Z", {
    _tag: "ToolActivity",
    id: "t1",
    label: "Feedback saved",
    status: "done",
  }),
  entry(4, "2026-12-20T10:03:00Z", {
    _tag: "ToolActivity",
    id: "t2",
    label: "Learning record saved",
    status: "done",
  }),
];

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
              {
                _tag: "Custom",
                id: "order",
                answer: true,
                value: null,
                state: null,
                version: "10aa84dd",
              },
            ],
            feedback: null,
            finishedAt: null,
            sessionId: "5b8f7c1e-2d3a-4b6c-9e8f-1a2b3c4d5e6f",
            closed: false,
            summary: null,
            addedRecords: [],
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

  describe("given an answer block with an answer and a UI state", () => {
    it.effect("should give both with the block", () =>
      Effect.gen(function* () {
        // Given
        yield* seed(
          [LessonFileMother.create()],
          [
            LessonProgressMother.create({
              answers: { order: { value: [0, 1, 2, 3] } },
              uiState: { order: { step: 2 } },
            }),
          ],
        );

        // When
        const response = yield* getLessonController({ dojoId: RUST, number: 1 });

        // Then
        const { blocks } = response.body as Api.LessonDto;
        expect(blocks.find((block) => block._tag === "Custom")).toEqual({
          _tag: "Custom",
          id: "order",
          answer: true,
          value: [0, 1, 2, 3],
          state: { step: 2 },
          version: "10aa84dd",
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a lesson republished with its answer block's HTML changed", () => {
    it.effect("should give the block the version of its new HTML", () =>
      Effect.gen(function* () {
        // Given
        yield* seed(
          [
            LessonFileMother.create({
              text: LessonFileMother.EXAMPLE.replace(
                '<div id="app"></div>',
                '<div id="app" class="fixed"></div>',
              ),
            }),
          ],
          [LessonProgressMother.create()],
        );

        // When
        const response = yield* getLessonController({ dojoId: RUST, number: 1 });

        // Then
        const { blocks } = response.body as Api.LessonDto;
        expect(blocks.find((block) => block._tag === "Custom")).toEqual(
          expect.objectContaining({ version: "8c4c0e50" }),
        );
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

  describe("given lesson 1 finished, reviewed and summed up, with records from lessons 1 and 2, and lesson 2's session live", () => {
    it.effect(
      "should give it closed, with when it was finished, its session, the summary and its records",
      () =>
        Effect.gen(function* () {
          // Given
          yield* seed([LessonFileMother.create()], [REVIEWED], S2);
          yield* seedTranscript([
            ...REVIEW,
            entry(5, "2026-12-20T10:04:00Z", { _tag: "TutorTextDelta", text: "Hoy has " }),
            entry(6, "2026-12-20T10:04:01Z", {
              _tag: "TutorTextDelta",
              text: "entendido los moves…",
            }),
            entry(7, "2026-12-20T10:05:00Z", { _tag: "TurnChanged", turn: "learner" }),
          ]);
          yield* seedRecords([
            record(6, "0006-pila-y-heap.md", "lesson: 2"),
            record(7, "0007-asignar-un-string.md", "lesson: 1"),
            record(8, "0008-mover-o-prestar.md", "lesson: 1"),
            record(9, "0009-domina-c.md", null),
            new LearningRecord({ number: 10, fileName: "0010-roto.md", text: "lesson: 1" }),
          ]);

          // When
          const response = yield* getLessonController({ dojoId: RUST, number: 1 });

          // Then
          expect(response).toEqual({
            status: 200,
            body: expect.objectContaining({
              finished: true,
              finishedAt: "2026-12-20T10:00:00.000Z",
              sessionId: S1,
              closed: true,
              summary: "Hoy has entendido los moves…",
              addedRecords: [7, 8],
            }),
          });
        }).pipe(Effect.provide(fakes())),
    );

    it.effect(
      "should give all the tutor says in its first turn after its feedback as the summary, sign-off included",
      () =>
        Effect.gen(function* () {
          // Given
          yield* seed([LessonFileMother.create()], [REVIEWED], S2);
          yield* seedTranscript([
            ...REVIEW,
            entry(5, "2026-12-20T10:04:00Z", { _tag: "TutorTextDelta", text: "Resumen." }),
            entry(6, "2026-12-20T10:04:30Z", {
              _tag: "ToolActivity",
              id: "t3",
              label: "Learning record saved",
              status: "done",
            }),
            entry(7, "2026-12-20T10:05:00Z", { _tag: "TutorTextDelta", text: "Todo guardado." }),
            entry(8, "2026-12-20T10:05:01Z", { _tag: "TurnChanged", turn: "learner" }),
            entry(9, "2026-12-20T10:06:00Z", { _tag: "LearnerMessage", text: "¡Gracias!" }),
            entry(10, "2026-12-20T10:06:01Z", { _tag: "TurnChanged", turn: "tutor" }),
            entry(11, "2026-12-20T10:07:00Z", { _tag: "TutorTextDelta", text: "De nada." }),
          ]);

          // When
          const response = yield* getLessonController({ dojoId: RUST, number: 1 });

          // Then
          expect(response).toEqual({
            status: 200,
            body: expect.objectContaining({ summary: "Resumen.\n\nTodo guardado." }),
          });
        }).pipe(Effect.provide(fakes())),
    );

    it.effect("should end the summary at a message the learner queued while the tutor wrote", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([LessonFileMother.create()], [REVIEWED], S2);
        yield* seedTranscript([
          ...REVIEW,
          entry(5, "2026-12-20T10:04:00Z", { _tag: "TutorTextDelta", text: "Resumen." }),
          entry(6, "2026-12-20T10:04:30Z", {
            _tag: "MessageQueued",
            id: THANKS,
            text: "¡Gracias!",
            from: "learner",
          }),
          entry(7, "2026-12-20T10:05:00Z", { _tag: "QueuedMessageSent", id: THANKS }),
          entry(8, "2026-12-20T10:05:01Z", { _tag: "TurnChanged", turn: "tutor" }),
          entry(9, "2026-12-20T10:06:00Z", { _tag: "TutorTextDelta", text: "De nada." }),
        ]);

        // When
        const response = yield* getLessonController({ dojoId: RUST, number: 1 });

        // Then
        expect(response).toEqual({
          status: 200,
          body: expect.objectContaining({ summary: "Resumen." }),
        });
      }).pipe(Effect.provide(fakes())),
    );

    it.effect(
      "should take the first turn the tutor speaks in when it gave its feedback without a word",
      () =>
        Effect.gen(function* () {
          // Given
          yield* seed([LessonFileMother.create()], [REVIEWED], S2);
          yield* seedTranscript([
            ...REVIEW,
            entry(5, "2026-12-20T10:04:00Z", { _tag: "TurnChanged", turn: "learner" }),
            entry(6, "2026-12-20T10:05:00Z", { _tag: "LearnerMessage", text: "¿Y el resumen?" }),
            entry(7, "2026-12-20T10:05:01Z", { _tag: "TurnChanged", turn: "tutor" }),
            entry(8, "2026-12-20T10:06:00Z", { _tag: "TutorTextDelta", text: "Resumen." }),
            entry(9, "2026-12-20T10:06:30Z", { _tag: "TurnChanged", turn: "learner" }),
          ]);

          // When
          const response = yield* getLessonController({ dojoId: RUST, number: 1 });

          // Then
          expect(response).toEqual({
            status: 200,
            body: expect.objectContaining({ summary: "Resumen." }),
          });
        }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given lesson 1 reviewed with no tutor message after its feedback, and lesson 2's session live", () => {
    it.effect("should give no summary", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([LessonFileMother.create()], [REVIEWED], S2);
        yield* seedTranscript([
          ...REVIEW,
          entry(5, "2026-12-20T10:05:00Z", { _tag: "TurnChanged", turn: "learner" }),
        ]);

        // When
        const response = yield* getLessonController({ dojoId: RUST, number: 1 });

        // Then
        expect(response).toEqual({
          status: 200,
          body: expect.objectContaining({ summary: null, addedRecords: [] }),
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given lesson 1 reviewed in the live session", () => {
    it.effect("should give it open, without reading its transcript or the learning records", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([LessonFileMother.create()], [REVIEWED], S1);

        // When
        const response = yield* getLessonController({ dojoId: RUST, number: 1 });

        // Then
        expect(response).toEqual({
          status: 200,
          body: expect.objectContaining({
            finished: true,
            sessionId: S1,
            closed: false,
            summary: null,
            addedRecords: [],
          }),
        });
      }).pipe(
        Effect.provide(
          Layer.mergeAll(
            InMemoryDojoRepository.layer,
            InMemoryLessonFileRepository.layer,
            InMemoryLessonProgressRepository.layer,
            InMemoryReferenceRepository.layer,
            InMemoryTranscriptRepository.layerFailing,
            InMemoryLearningRecordRepository.layerFailing,
          ),
        ),
      ),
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
            InMemoryTranscriptRepository.layer,
            InMemoryLearningRecordRepository.layer,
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
    InMemoryTranscriptRepository.layer,
    InMemoryLearningRecordRepository.layer,
  );
}

const seedTranscript = Effect.fn(function* (entries: ReadonlyArray<TranscriptEntry>) {
  yield* InMemoryTranscriptRepository.InMemoryTranscriptStore.use((store) =>
    Ref.set(
      store.lines,
      entries.map((entry) => ({ dojoId: RUST, sessionId: S1, entry })),
    ),
  );
});

const seedRecords = Effect.fn(function* (records: ReadonlyArray<LearningRecord>) {
  yield* InMemoryLearningRecordRepository.InMemoryLearningRecordStore.use((store) =>
    Ref.set(store.records, new Map([[RUST, records]])),
  );
});

function entry(seq: number, at: string, event: TranscriptEntry["event"]) {
  return new TranscriptEntry({ seq: Seq.make(seq), at: DateTime.makeUnsafe(at), event });
}

function record(number: number, fileName: string, lesson: string | null) {
  return new LearningRecord({
    number,
    fileName,
    text: [
      "---",
      lesson === null ? "kind: prior" : "kind: understood",
      ...(lesson === null ? [] : [lesson]),
      "---",
      `# Record ${number}`,
      "Lo que mostró.",
      "",
    ].join("\n"),
  });
}

// The Dojo's session is `live`: lesson 1's own, unless a later lesson started.
const seed = Effect.fn(function* (
  lessons: ReadonlyArray<LessonFile>,
  progress: ReadonlyArray<LessonProgress>,
  live: SessionId = S1,
) {
  yield* InMemoryDojoRepository.InMemoryDojoStore.use((store) =>
    Ref.set(store.dojos, [
      DojoMother.create({
        id: RUST,
        liveSession: Option.some(new LiveSession({ id: live, nativeId: Option.none() })),
      }),
    ]),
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
