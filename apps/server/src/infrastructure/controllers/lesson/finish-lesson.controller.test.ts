import { type DojoDto, DojoId, LessonNumber } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { DateTime, Effect, Layer, Option, Ref } from "effect";
import { TestClock } from "effect/testing";
import * as SessionSupervisor from "../../../application/supervisors/session/session.supervisor";
import { Connection } from "../../../domain/entities/connection.entity";
import * as DojoMother from "../../../domain/entities/dojo.mother";
import { LessonFile } from "../../../domain/entities/lesson-file.entity";
import type { LessonProgress } from "../../../domain/entities/lesson-progress.entity";
import * as LessonProgressMother from "../../../domain/entities/lesson-progress.mother";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import type { ProviderEvent } from "../../../domain/repositories/provider.repository";
import { SessionNativeId } from "../../../domain/value-objects/session-native-id.vo";
import * as InMemoryClientEventRepository from "../../repositories/client-event/in-memory-client-event.repository";
import * as InMemoryConnectionRepository from "../../repositories/connection/in-memory-connection.repository";
import * as InMemoryDojoRepository from "../../repositories/dojo/in-memory-dojo.repository";
import * as InMemoryLearningRecordRepository from "../../repositories/files/in-memory-learning-record.repository";
import * as InMemoryMissionRepository from "../../repositories/files/in-memory-mission.repository";
import * as InMemoryReferenceRepository from "../../repositories/files/in-memory-reference.repository";
import * as InMemoryLessonFileRepository from "../../repositories/lesson/in-memory-lesson-file.repository";
import * as InMemoryLessonProgressRepository from "../../repositories/lesson/in-memory-lesson-progress.repository";
import * as InMemoryMcpServerRepository from "../../repositories/mcp-server/in-memory-mcp-server.repository";
import * as InMemoryProviderRepository from "../../repositories/provider/in-memory-provider.repository";
import * as InMemoryTranscriptRepository from "../../repositories/transcript/in-memory-transcript.repository";
import { createDojoController } from "../dojo/create-dojo.controller";
import { listDojosController } from "../dojo/list-dojos.controller";
import { finishLessonController } from "./finish-lesson.controller";

const CREATED_AT = DateTime.makeUnsafe("2026-12-20T09:00:00Z");
const FINISHED_AT = DateTime.makeUnsafe("2026-12-20T10:00:00Z");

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
  "attempts: 2",
  "options:",
  "  - text: Copies it, so both stay valid",
  "  - text: Moves it, so `a` is invalid",
  "    correct: true",
  "  - text: Borrows it until `b` drops",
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
].join("\n");

const ANSWERS = {
  quizHistory: { w1: { picks: [2, 1], outcome: "got-it" as const } },
  answers: { f1: { text: "fn len…", revealed: false } },
};

const FINISH = {
  text: [
    "The learner finished lesson 1. Their answers, by block:",
    "",
    "```json",
    JSON.stringify(
      [
        { id: "w1", type: "quiz", picks: [2, 1], gotIt: true },
        { id: "q2", type: "quiz", unanswered: true },
        { id: "f1", type: "freeform", text: "fn len…", revealed: false },
      ],
      null,
      2,
    ),
    "```",
  ].join("\n"),
};

const KICKOFF = {
  text: "Today is 2026-12-20. This is the learner's first session, so there are no earlier lessons.\nThe learner wants to learn: Rust para firmware",
};

const TURN_ENDED: ReadonlyArray<ProviderEvent> = [
  { _tag: "SessionStarted", nativeId: SessionNativeId.make("n1") },
  { _tag: "TextDelta", text: "Hola" },
  { _tag: "TextDelta", text: ", ¿para qué?" },
  { _tag: "TurnEnded", reason: "completed" },
];

const OPEN_TURN: ReadonlyArray<ProviderEvent> = [
  { _tag: "SessionStarted", nativeId: SessionNativeId.make("n1") },
  { _tag: "TextDelta", text: "Hola" },
];

describe("finishLessonController", () => {
  describe("given lesson 1 in progress on the learner's turn", () => {
    it.effect("should freeze the lesson, send the answers and move the Dojo to reviewing", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* studying(TURN_ENDED, 4);
        yield* TestClock.setTime(FINISHED_AT.epochMilliseconds);

        // When
        const response = yield* finishLessonController({ dojoId, number: 1 });

        // Then
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
        const listed = (yield* listDojosController({})).body as ReadonlyArray<DojoDto>;
        expect({
          response,
          progress: yield* storedProgress(dojoId),
          received: (yield* provider.sessions).map((session) => session.received.at(-1)),
          phase: listed.map((dojo) => dojo.phase),
        }).toEqual({
          response: { status: 200, body: {} },
          progress: [
            LessonProgressMother.create({
              ...ANSWERS,
              sessionId: yield* liveSessionId(dojoId),
              finished: true,
              finishedAt: Option.some(DateTime.makeUnsafe("2026-12-20T10:00:00.000Z")),
            }),
          ],
          received: [FINISH],
          phase: ["reviewing"],
        });
      }).pipe(Effect.provide(fakes())),
    );

    it.effect("should refuse to finish it twice, sending nothing more", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* studying(TURN_ENDED, 4);
        yield* TestClock.setTime(FINISHED_AT.epochMilliseconds);
        yield* finishLessonController({ dojoId, number: 1 });
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
        const before = (yield* provider.sessions).map((session) => session.received);

        // When
        const response = yield* finishLessonController({ dojoId, number: 1 });

        // Then
        expect({
          response,
          received: (yield* provider.sessions).map((session) => session.received),
        }).toEqual({
          response: { status: 409, body: { _tag: "LessonFinished" } },
          received: before,
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given lesson 1 in progress during the tutor's turn", () => {
    it.effect("should finish it and queue the answers for when the turn ends", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* studying(OPEN_TURN, 2);

        // When
        const response = yield* finishLessonController({ dojoId, number: 1 });

        // Then
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
        const transcript = yield* InMemoryTranscriptRepository.InMemoryTranscriptStore;
        const last = (yield* Ref.get(transcript.lines)).at(-1)?.entry.event;
        expect({
          response,
          received: (yield* provider.sessions).map((session) => session.received),
          last: last?._tag === "MessageQueued" ? { _tag: last._tag, text: last.text } : last,
        }).toEqual({
          response: { status: 200, body: {} },
          received: [[KICKOFF]],
          last: { _tag: "MessageQueued", text: FINISH.text },
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a lesson not published", () => {
    it.effect("should fail as not found, sending nothing", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* studying(TURN_ENDED, 4);

        // When
        const response = yield* finishLessonController({ dojoId, number: 2 });

        // Then
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
        expect({
          response,
          received: (yield* provider.sessions).map((session) => session.received),
        }).toEqual({
          response: { status: 404, body: { _tag: "LessonNotFound" } },
          received: [[KICKOFF]],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a Dojo that doesn't exist", () => {
    it.effect("should fail as not found", () =>
      Effect.gen(function* () {
        // When
        const response = yield* finishLessonController({
          dojoId: "9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d",
          number: 1,
        });

        // Then
        expect(response).toEqual({ status: 404, body: { _tag: "DojoNotFound" } });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a request without a lesson number", () => {
    it.effect("should fail as an invalid request", () =>
      Effect.gen(function* () {
        // When
        const response = yield* finishLessonController({
          dojoId: "9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d",
        });

        // Then
        expect(response).toEqual({ status: 400, body: { _tag: "InvalidRequest" } });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given the progress cannot be read", () => {
    it.effect("should fail as an internal error", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");
        yield* InMemoryDojoRepository.InMemoryDojoStore.use((store) =>
          Ref.set(store.dojos, [DojoMother.create({ id: dojoId })]),
        );

        // When
        const response = yield* finishLessonController({ dojoId, number: 1 });

        // Then
        expect(response).toEqual({ status: 500, body: { _tag: "InternalError" } });
      }).pipe(Effect.provide(failingProgress())),
    );
  });
});

function fakes() {
  return withProgress(InMemoryLessonProgressRepository.layer);
}

function failingProgress() {
  return withProgress(InMemoryLessonProgressRepository.layerFailing);
}

function withProgress<A, R>(progress: Layer.Layer<A, never, R>) {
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
        progress,
      ),
    ),
  );
}
// A Dojo whose live session's tutor played `events`, with lesson 1 published by that session and
// answered as ANSWERS says; `published` counts the client events those make.
const studying = Effect.fn(function* (events: ReadonlyArray<ProviderEvent>, published: number) {
  yield* TestClock.setTime(CREATED_AT.epochMilliseconds);
  yield* InMemoryConnectionRepository.InMemoryConnectionStore.use((store) =>
    Ref.set(
      store.connection,
      new Connection({ inUse: Option.some("claude-code"), apiKey: Option.none() }),
    ),
  );
  yield* InMemoryProviderRepository.InMemoryProviderStore.use((store) => store.script(events));
  const response = yield* createDojoController({ topic: "Rust para firmware" });
  const dojoId = DojoId.make((response.body as DojoDto).id);
  yield* InMemoryClientEventRepository.awaitPublished(published);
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
  yield* InMemoryLessonProgressRepository.InMemoryLessonProgressStore.use((store) =>
    Ref.set(
      store.progress,
      new Map([[dojoId, [LessonProgressMother.create({ ...ANSWERS, sessionId })]]]),
    ),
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
