import { type DojoDto, DojoId, LessonNumber } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { DateTime, Effect, Layer, Option, Ref, SubscriptionRef } from "effect";
import { TestClock } from "effect/testing";
import * as SessionSupervisor from "@/application/supervisors/session/session.supervisor";
import { Connection } from "@/domain/entities/connection.entity";
import { LessonFile } from "@/domain/entities/lesson-file.entity";
import type { LessonProgress } from "@/domain/entities/lesson-progress.entity";
import * as LessonProgressMother from "@/domain/entities/lesson-progress.mother";
import { DojoRepository } from "@/domain/repositories/dojo.repository";
import type { ProviderEvent } from "@/domain/repositories/provider.repository";
import { SessionNativeId } from "@/domain/value-objects/session-native-id.vo";
import * as InMemoryClientEventRepository from "@/infrastructure/repositories/client-event/in-memory-client-event.repository";
import * as InMemoryConnectionRepository from "@/infrastructure/repositories/connection/in-memory-connection.repository";
import * as InMemoryDojoRepository from "@/infrastructure/repositories/dojo/in-memory-dojo.repository";
import * as InMemoryLearningRecordRepository from "@/infrastructure/repositories/files/in-memory-learning-record.repository";
import * as InMemoryMissionRepository from "@/infrastructure/repositories/files/in-memory-mission.repository";
import * as InMemoryReferenceRepository from "@/infrastructure/repositories/files/in-memory-reference.repository";
import * as InMemoryLessonFileRepository from "@/infrastructure/repositories/lesson/in-memory-lesson-file.repository";
import * as InMemoryLessonProgressRepository from "@/infrastructure/repositories/lesson/in-memory-lesson-progress.repository";
import * as InMemoryMcpServerRepository from "@/infrastructure/repositories/mcp-server/in-memory-mcp-server.repository";
import * as InMemoryProviderRepository from "@/infrastructure/repositories/provider/in-memory-provider.repository";
import * as InMemoryTranscriptRepository from "@/infrastructure/repositories/transcript/in-memory-transcript.repository";
import { createDojoController } from "@/infrastructure/controllers/dojo/create-dojo.controller";
import { listDojosController } from "@/infrastructure/controllers/dojo/list-dojos.controller";
import { giveFeedbackController } from "./give-feedback.controller";

const CREATED_AT = DateTime.makeUnsafe("2026-12-20T09:00:00Z");
const FINISHED_AT = DateTime.makeUnsafe("2026-12-20T10:00:00Z");
const GIVEN_AT = DateTime.makeUnsafe("2026-12-20T10:05:00Z");

const LESSON = [
  "---",
  "title: Ownership and borrowing",
  "objective: Predict when a value moves and when it is borrowed.",
  "duration: 15",
  "primarySource:",
  "  title: The Rust Book, ch. 4",
  "  url: https://doc.rust-lang.org/book/ch04-00-understanding-ownership.html",
  "---",
  "Each value has one owner.",
  "",
  "```quiz id=w1",
  "question: What does `let b = a;` do to a `String` named `a`?",
  "options:",
  "  - text: Copies it, so both stay valid",
  "  - text: Moves it, so `a` is invalid",
  "    correct: true",
  "```",
  "",
  "```quiz id=q2",
  "question: Does `let n = m;` move an `i32`?",
  "options:",
  "  - text: No, it copies it",
  "    correct: true",
  "  - text: Yes, it moves it",
  "```",
  "",
  "````freeform id=f1",
  "mode: code",
  "language: rust",
  "prompt: Write a function that takes a `&str` and returns its length.",
  "solution: |",
  "  ```rust",
  "  fn len(s: &str) -> usize { s.len() }",
  "  ```",
  "````",
  "",
  "```custom id=stack",
  '<div id="app"></div>',
  "```",
  "",
].join("\n");

const ANSWERS = {
  quizHistory: { w1: { picks: [1] } },
  answers: { f1: { text: "fn len(s: &str) -> usize", revealed: false } },
};

const FEEDBACK = {
  items: [
    { blockId: "w1", verdict: "correct", comment: "Bien." },
    { blockId: "f1", verdict: "partial", comment: "Falta el lifetime." },
  ],
};

const SAVED = "Feedback saved. Sum it up in the chat, then update the learning records.";

const TURN_ENDED: ReadonlyArray<ProviderEvent> = [
  { _tag: "SessionStarted", nativeId: SessionNativeId.make("n1") },
  { _tag: "TextDelta", text: "Hola" },
  { _tag: "TurnEnded", reason: "completed" },
];

describe("giveFeedbackController", () => {
  describe("given lesson 1 finished", () => {
    it.effect("should keep the feedback, move the Dojo to ready and tell the client", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* withLesson({ finished: true });
        yield* TestClock.setTime(GIVEN_AT.epochMilliseconds);

        // When
        const response = yield* giveFeedbackController(FEEDBACK, dojoId);

        // Then
        const listed = (yield* listDojosController({})).body as ReadonlyArray<DojoDto>;
        expect({
          response,
          progress: yield* storedProgress(dojoId),
          phase: listed.map((dojo) => dojo.phase),
          last: (yield* publishedEvents()).at(-1),
        }).toEqual({
          response: { text: SAVED, isError: false },
          progress: [
            finishedProgress(yield* liveSessionId(dojoId), {
              feedback: Option.some({
                items: {
                  w1: { verdict: "correct", comment: "Bien." },
                  f1: { verdict: "partial", comment: "Falta el lifetime." },
                },
                givenAt: DateTime.makeUnsafe("2026-12-20T10:05:00.000Z"),
              }),
            }),
          ],
          phase: ["ready"],
          last: {
            topic: "dojo",
            event: { _tag: "FeedbackGiven", dojoId, number: LessonNumber.make(1) },
          },
        });
      }).pipe(Effect.provide(fakes())),
    );

    it.effect("should replace the feedback when the tutor gives it again", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* withLesson({ finished: true });
        yield* giveFeedbackController(FEEDBACK, dojoId);

        // When
        const response = yield* giveFeedbackController(
          { items: [{ blockId: "w1", verdict: "incorrect", comment: "Mira el move." }] },
          dojoId,
        );

        // Then
        const [progress] = yield* storedProgress(dojoId);
        expect({
          response,
          items: Option.map(progress?.feedback ?? Option.none(), (feedback) => feedback.items),
        }).toEqual({
          response: { text: SAVED, isError: false },
          items: Option.some({ w1: { verdict: "incorrect", comment: "Mira el move." } }),
        });
      }).pipe(Effect.provide(fakes())),
    );

    it.effect.each([
      ["a prose block", "intro"],
      ["an unknown block", "zzz"],
      ["a custom block that records no answer", "stack"],
    ] as const)("with feedback on %s, should name it and keep nothing", ([, blockId]) =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* withLesson({ finished: true });
        const before = yield* storedProgress(dojoId);
        const published = (yield* publishedEvents()).length;

        // When
        const response = yield* giveFeedbackController(
          { items: [...FEEDBACK.items, { blockId, verdict: "correct", comment: "Bien." }] },
          dojoId,
        );

        // Then
        expect({
          response,
          progress: yield* storedProgress(dojoId),
          published: (yield* publishedEvents()).length,
        }).toEqual({
          response: {
            text: [
              "give_feedback's input is invalid. Fix it and call it again.",
              `items: ${blockId} is not a block of lesson 1 that holds an answer.`,
            ].join("\n"),
            isError: true,
          },
          progress: before,
          published,
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given lesson 1 not finished yet", () => {
    it.effect("should refuse the feedback and keep nothing", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* withLesson({ finished: false });
        const before = yield* storedProgress(dojoId);

        // When
        const response = yield* giveFeedbackController(FEEDBACK, dojoId);

        // Then
        const listed = (yield* listDojosController({})).body as ReadonlyArray<DojoDto>;
        expect({
          response,
          progress: yield* storedProgress(dojoId),
          phase: listed.map((dojo) => dojo.phase),
        }).toEqual({
          response: { text: "The learner hasn't finished lesson 1 yet.", isError: true },
          progress: before,
          phase: ["studying"],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a verdict that isn't one", () => {
    it.effect("should answer the input as invalid", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* withLesson({ finished: true });

        // When
        const response = yield* giveFeedbackController(
          { items: [{ blockId: "w1", verdict: "great", comment: "Bien." }] },
          dojoId,
        );

        // Then
        expect({
          first: response.text.split("\n")[0],
          path: response.text.split("\n")[1]?.split(":")[0],
          isError: response.isError,
        }).toEqual({
          first: "give_feedback's input is invalid. Fix it and call it again.",
          path: "items.0.verdict",
          isError: true,
        });
      }).pipe(Effect.provide(fakes())),
    );
  });
});

function fakes() {
  return SessionSupervisor.layer.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        InMemoryDojoRepository.layer,
        InMemoryProviderRepository.layer,
        InMemoryConnectionRepository.layer,
        InMemoryTranscriptRepository.layer,
        InMemoryClientEventRepository.layer,
        InMemoryLearningRecordRepository.layer,
        InMemoryMissionRepository.layer,
        InMemoryMcpServerRepository.layer,
        InMemoryReferenceRepository.layer,
        InMemoryLessonFileRepository.layer,
        InMemoryLessonProgressRepository.layer,
      ),
    ),
  );
}

function finishedProgress(
  sessionId: LessonProgress["sessionId"],
  overrides: Partial<ConstructorParameters<typeof LessonProgress>[0]> = {},
) {
  return LessonProgressMother.create({
    ...ANSWERS,
    sessionId,
    finished: true,
    finishedAt: Option.some(FINISHED_AT),
    ...overrides,
  });
}

// A Dojo whose live session published lesson 1, answered as ANSWERS says, finished or not.
const withLesson = Effect.fn(function* (lesson: { finished: boolean }) {
  yield* TestClock.setTime(CREATED_AT.epochMilliseconds);
  yield* InMemoryConnectionRepository.InMemoryConnectionStore.use((store) =>
    Ref.set(
      store.connection,
      new Connection({ inUse: Option.some("claude-code"), apiKey: Option.none() }),
    ),
  );
  yield* InMemoryProviderRepository.InMemoryProviderStore.use((store) => store.script(TURN_ENDED));
  const response = yield* createDojoController({ topic: "Rust para firmware" });
  const dojoId = DojoId.make((response.body as DojoDto).id);
  // The session's start, its text and the end of its turn.
  yield* InMemoryClientEventRepository.awaitPublished(3);
  yield* InMemoryLessonFileRepository.InMemoryLessonFileStore.use((store) =>
    Ref.set(
      store.lessons,
      new Map([
        [
          dojoId,
          [
            new LessonFile({
              number: LessonNumber.make(1),
              fileName: "0001-ownership.md",
              text: LESSON,
            }),
          ],
        ],
      ]),
    ),
  );
  const sessionId = yield* liveSessionId(dojoId);
  const progress = lesson.finished
    ? finishedProgress(sessionId)
    : LessonProgressMother.create({ ...ANSWERS, sessionId });
  yield* InMemoryLessonProgressRepository.InMemoryLessonProgressStore.use((store) =>
    Ref.set(store.progress, new Map([[dojoId, [progress]]])),
  );
  return dojoId;
});

const liveSessionId = Effect.fn(function* (dojoId: DojoId) {
  const dojo = yield* (yield* DojoRepository).get(dojoId);
  return Option.getOrThrow(Option.flatMap(dojo, (found) => found.liveSession)).id;
});

const storedProgress = (dojoId: DojoId) =>
  InMemoryLessonProgressRepository.InMemoryLessonProgressStore.use((store) =>
    Ref.get(store.progress).pipe(
      Effect.map((all): ReadonlyArray<LessonProgress> => all.get(dojoId) ?? []),
    ),
  );

const publishedEvents = () =>
  InMemoryClientEventRepository.InMemoryClientEventStore.use((store) =>
    SubscriptionRef.get(store.published),
  );
