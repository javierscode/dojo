import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  type DojoDto,
  DojoId,
  LessonNumber,
  QueuedMessageId,
  type SendMessageQueuedResponseDto,
  Seq,
  SessionId,
} from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { DateTime, Effect, Layer, Option, Ref } from "effect";
import { TestClock } from "effect/testing";
import * as SessionSupervisor from "../../../application/supervisors/session/session.supervisor";
import { Connection } from "../../../domain/entities/connection.entity";
import { LiveSession } from "../../../domain/entities/dojo.entity";
import * as DojoMother from "../../../domain/entities/dojo.mother";
import * as LessonProgressMother from "../../../domain/entities/lesson-progress.mother";
import { TranscriptEntry } from "../../../domain/entities/transcript-entry.entity";
import type { ProviderEvent } from "../../../domain/repositories/provider.repository";
import { SessionNativeId } from "../../../domain/value-objects/session-native-id.vo";
import * as InMemoryClientEventRepository from "../../repositories/client-event/in-memory-client-event.repository";
import * as InMemoryLearningRecordRepository from "../../repositories/files/in-memory-learning-record.repository";
import * as InMemoryMissionRepository from "../../repositories/files/in-memory-mission.repository";
import * as InMemoryMcpServerRepository from "../../repositories/mcp-server/in-memory-mcp-server.repository";
import * as InMemoryLessonProgressRepository from "../../repositories/lesson/in-memory-lesson-progress.repository";
import * as InMemoryConnectionRepository from "../../repositories/connection/in-memory-connection.repository";
import * as FsDojoRepository from "../../repositories/dojo/fs-dojo.repository";
import * as InMemoryDojoRepository from "../../repositories/dojo/in-memory-dojo.repository";
import * as InMemoryProviderRepository from "../../repositories/provider/in-memory-provider.repository";
import * as FsTranscriptRepository from "../../repositories/transcript/fs-transcript.repository";
import * as InMemoryTranscriptRepository from "../../repositories/transcript/in-memory-transcript.repository";
import { createDojoController } from "../dojo/create-dojo.controller";
import { getTranscriptController } from "./get-transcript.controller";
import { sendMessageController } from "./send-message.controller";

const REPLY: ReadonlyArray<ProviderEvent> = [
  { _tag: "SessionStarted", nativeId: SessionNativeId.make("n1") },
  { _tag: "TextDelta", text: "Hola" },
  { _tag: "TextDelta", text: ", ¿para qué?" },
  { _tag: "TurnEnded", reason: "completed" },
];

const TARTINE = { query: "tartine" };
// Relative paths resolve against the Dojo's folder, whose id the test only learns later.
const RESOURCES = { file_path: "RESOURCES.md", content: "- Tartine Bread" };
const NOTES = { file_path: "NOTES.md", content: "Prefers short lessons." };

const AT = DateTime.makeUnsafe("2026-12-20T12:00:00Z");

const SIX_PM = new Date(2026, 11, 20, 18, 0);

function usageLimitUntil(retryAt: Date): ProviderEvent {
  return {
    _tag: "TurnEnded",
    reason: "failed",
    kind: "usage-limit",
    message: "You've hit your limit · resets 6pm",
    retryAt: Option.some(retryAt),
  };
}

describe("getTranscriptController", () => {
  describe("given a Dojo whose tutor streams its first reply", () => {
    it.effect("should store and push each event in order, recording the native session id", () =>
      Effect.gen(function* () {
        // Given
        yield* TestClock.setTime(AT.epochMilliseconds);
        yield* connect();
        yield* script(REPLY);

        // When
        const dojoId = yield* createDojo("Rust para firmware");
        const published = yield* InMemoryClientEventRepository.awaitPublished(4);

        // Then
        const dojos = yield* Ref.get((yield* InMemoryDojoRepository.InMemoryDojoStore).dojos);
        const lines = yield* Ref.get(
          (yield* InMemoryTranscriptRepository.InMemoryTranscriptStore).lines,
        );
        const sessionId = liveSessionId(dojos[0]?.liveSession);
        expect({ published, lines, liveSession: dojos[0]?.liveSession }).toEqual({
          published: [
            { topic: "dojo", event: { _tag: "SessionStarted", dojoId, seq: 1 } },
            { topic: "dojo", event: { _tag: "TutorTextDelta", dojoId, seq: 2, text: "Hola" } },
            {
              topic: "dojo",
              event: { _tag: "TutorTextDelta", dojoId, seq: 3, text: ", ¿para qué?" },
            },
            { topic: "dojo", event: { _tag: "TurnChanged", dojoId, seq: 4, turn: "learner" } },
          ],
          lines: [
            line(dojoId, sessionId, 1, {
              _tag: "SessionStarted",
              nativeId: SessionNativeId.make("n1"),
            }),
            line(dojoId, sessionId, 2, { _tag: "TutorTextDelta", text: "Hola" }),
            line(dojoId, sessionId, 3, { _tag: "TutorTextDelta", text: ", ¿para qué?" }),
            line(dojoId, sessionId, 4, { _tag: "TurnChanged", turn: "learner" }),
          ],
          liveSession: Option.some(
            new LiveSession({
              id: sessionId,
              nativeId: Option.some(SessionNativeId.make("n1")),
            }),
          ),
        });
      }).pipe(Effect.provide(fakes())),
    );

    it.effect("should read the reply as one tutor message on the learner's turn", () =>
      Effect.gen(function* () {
        // Given
        yield* connect();
        yield* script(REPLY);
        const dojoId = yield* createDojo("Rust para firmware");
        yield* InMemoryClientEventRepository.awaitPublished(4);

        // When
        const response = yield* getTranscriptController({ dojoId });

        // Then
        expect(response).toEqual({
          status: 200,
          body: {
            seq: 4,
            turn: "learner",
            items: [{ kind: "message", role: "tutor", text: "Hola, ¿para qué?" }],
            queued: [],
            tutorWriting: false,
            previous: null,
          },
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given the learner has answered the tutor", () => {
    it.effect("should read both messages, with the tutor working", () =>
      Effect.gen(function* () {
        // Given
        yield* connect();
        yield* script(REPLY);
        const dojoId = yield* createDojo("Rust para firmware");
        yield* InMemoryClientEventRepository.awaitPublished(4);
        yield* sendMessageController({ dojoId, text: "Para un ESP32" });

        // When
        const response = yield* getTranscriptController({ dojoId });

        // Then
        expect(response).toEqual({
          status: 200,
          body: {
            seq: 6,
            turn: "tutor",
            items: [
              { kind: "message", role: "tutor", text: "Hola, ¿para qué?" },
              { kind: "message", role: "learner", text: "Para un ESP32" },
            ],
            queued: [],
            tutorWriting: false,
            previous: null,
          },
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given the app restarts after the tutor replied", () => {
    it.effect("should read the same conversation from the Dojo's folder", () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* temporaryFolder();
        const dojoId = yield* Effect.gen(function* () {
          yield* connect();
          yield* script(REPLY);
          const id = yield* createDojo("Rust para firmware");
          yield* InMemoryClientEventRepository.awaitPublished(4);
          return id;
        }).pipe(Effect.provide(fsFakes(folder)));

        // When
        const response = yield* getTranscriptController({ dojoId }).pipe(
          Effect.provide(fsFakes(folder)),
        );

        // Then
        expect(response).toEqual({
          status: 200,
          body: {
            seq: 4,
            turn: "learner",
            items: [{ kind: "message", role: "tutor", text: "Hola, ¿para qué?" }],
            queued: [],
            tutorWriting: false,
            previous: null,
          },
        });
      }),
    );
  });

  describe("given a message queued while the tutor writes", () => {
    it.effect("should read it as queued, apart from the conversation", () =>
      Effect.gen(function* () {
        // Given
        yield* connect();
        yield* script(REPLY.slice(0, 2));
        const dojoId = yield* createDojo("Rust para firmware");
        yield* InMemoryClientEventRepository.awaitPublished(2);
        const sent = yield* sendMessageController({ dojoId, text: "Y en no_std?" });
        const id = (sent.body as Partial<SendMessageQueuedResponseDto>).queued?.id;

        // When
        const response = yield* getTranscriptController({ dojoId });

        // Then
        expect(response).toEqual({
          status: 200,
          body: {
            seq: 3,
            turn: "tutor",
            items: [{ kind: "message", role: "tutor", text: "Hola" }],
            queued: [{ id, text: "Y en no_std?", from: "learner", lessonFinished: null }],
            tutorWriting: true,
            previous: null,
          },
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given the app quit with a message still queued", () => {
    it.effect("should still show it queued on the next launch", () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* temporaryFolder();
        const { dojoId, id } = yield* Effect.gen(function* () {
          yield* connect();
          yield* script(REPLY.slice(0, 2));
          const dojoId = yield* createDojo("Rust para firmware");
          yield* InMemoryClientEventRepository.awaitPublished(2);
          const sent = yield* sendMessageController({ dojoId, text: "Y en no_std?" });
          return { dojoId, id: (sent.body as Partial<SendMessageQueuedResponseDto>).queued?.id };
        }).pipe(Effect.provide(fsFakes(folder)));

        // When
        const response = yield* getTranscriptController({ dojoId }).pipe(
          Effect.provide(fsFakes(folder)),
        );

        // Then
        expect(response).toEqual({
          status: 200,
          body: {
            seq: 4,
            turn: "learner",
            items: [{ kind: "message", role: "tutor", text: "Hola" }, { kind: "stopped-on-quit" }],
            queued: [{ id, text: "Y en no_std?", from: "learner", lessonFinished: null }],
            tutorWriting: false,
            previous: null,
          },
        });
      }),
    );
  });

  describe("given the app quit during the tutor's turn", () => {
    it.effect("should read where the turn stopped on the next launch, on the learner's turn", () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* temporaryFolder();
        const dojoId = yield* Effect.gen(function* () {
          yield* connect();
          yield* script(REPLY.slice(0, 2));
          const dojoId = yield* createDojo("Rust para firmware");
          yield* InMemoryClientEventRepository.awaitPublished(2);
          return dojoId;
        }).pipe(Effect.provide(fsFakes(folder)));

        // When
        const response = yield* getTranscriptController({ dojoId }).pipe(
          Effect.provide(fsFakes(folder)),
        );

        // Then
        expect(response).toEqual({
          status: 200,
          body: {
            seq: 3,
            turn: "learner",
            items: [{ kind: "message", role: "tutor", text: "Hola" }, { kind: "stopped-on-quit" }],
            queued: [],
            tutorWriting: false,
            previous: null,
          },
        });
      }),
    );
  });

  describe("given the tutor's turn fails on a usage limit until 18:00", () => {
    it.effect("should end the conversation with the failure, and close the session", () =>
      Effect.gen(function* () {
        // Given
        yield* connect();
        yield* script([...REPLY.slice(0, 2), usageLimitUntil(SIX_PM)]);
        const dojoId = yield* createDojo("Rust para firmware");
        yield* InMemoryClientEventRepository.awaitPublished(4);
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
        // The session closes once the turn's last event is out.
        yield* provider.awaitSessions((sessions) => sessions.every((session) => session.closed));

        // When
        const response = yield* getTranscriptController({ dojoId });

        // Then
        expect({
          response,
          closed: (yield* provider.sessions).map((session) => session.closed),
        }).toEqual({
          response: {
            status: 200,
            body: {
              seq: 4,
              turn: "learner",
              items: [
                { kind: "message", role: "tutor", text: "Hola" },
                { kind: "failure", failure: "usage-limit", retryAt: SIX_PM.toISOString() },
              ],
              queued: [],
              tutorWriting: false,
              previous: null,
            },
          },
          closed: [true],
        });
      }).pipe(Effect.provide(fakes())),
    );

    it.effect("should read the failure again after a restart", () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* temporaryFolder();
        const dojoId = yield* Effect.gen(function* () {
          yield* connect();
          yield* script([...REPLY.slice(0, 2), usageLimitUntil(SIX_PM)]);
          const id = yield* createDojo("Rust para firmware");
          yield* InMemoryClientEventRepository.awaitPublished(4);
          return id;
        }).pipe(Effect.provide(fsFakes(folder)));

        // When
        const response = yield* getTranscriptController({ dojoId }).pipe(
          Effect.provide(fsFakes(folder)),
        );

        // Then
        expect(response).toEqual({
          status: 200,
          body: {
            seq: 4,
            turn: "learner",
            items: [
              { kind: "message", role: "tutor", text: "Hola" },
              { kind: "failure", failure: "usage-limit", retryAt: SIX_PM.toISOString() },
            ],
            queued: [],
            tutorWriting: false,
            previous: null,
          },
        });
      }),
    );
  });

  describe("given the tutor's session ends mid-turn without a word", () => {
    it.effect("should end the conversation with a crash, and close the session", () =>
      Effect.gen(function* () {
        // Given
        yield* connect();
        yield* script(REPLY.slice(0, 2));
        const dojoId = yield* createDojo("Rust para firmware");
        yield* InMemoryClientEventRepository.awaitPublished(2);
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;

        // When
        yield* provider.end;
        yield* InMemoryClientEventRepository.awaitPublished(4);
        yield* provider.awaitSessions((sessions) => sessions.every((session) => session.closed));

        // Then
        expect({
          response: yield* getTranscriptController({ dojoId }),
          closed: (yield* provider.sessions).map((session) => session.closed),
        }).toEqual({
          response: {
            status: 200,
            body: {
              seq: 4,
              turn: "learner",
              items: [
                { kind: "message", role: "tutor", text: "Hola" },
                { kind: "failure", failure: "crash", retryAt: null },
              ],
              queued: [],
              tutorWriting: false,
              previous: null,
            },
          },
          closed: [true],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given the tutor searches the web while it replies", () => {
    it.effect("should keep one activity line, done, between its messages", () =>
      Effect.gen(function* () {
        // Given
        yield* connect();
        yield* script([
          { _tag: "SessionStarted", nativeId: SessionNativeId.make("n1") },
          { _tag: "TextDelta", text: "Busco guías." },
          {
            _tag: "ToolActivity",
            toolUseId: "t1",
            tool: "WebSearch",
            input: TARTINE,
            status: "running",
          },
          {
            _tag: "ToolActivity",
            toolUseId: "t1",
            tool: "WebSearch",
            input: TARTINE,
            status: "done",
          },
          { _tag: "TextDelta", text: "Encontré cinco." },
          { _tag: "TurnEnded", reason: "completed" },
        ]);
        const dojoId = yield* createDojo("pan de masa madre");
        const published = yield* InMemoryClientEventRepository.awaitPublished(6);

        // When
        const response = yield* getTranscriptController({ dojoId });

        // Then
        expect({ pushed: published.slice(2, 4), response }).toEqual({
          pushed: [
            {
              topic: "dojo",
              event: {
                _tag: "ToolActivityChanged",
                dojoId,
                seq: 3,
                id: "t1",
                label: "Searched the web for tartine",
                status: "running",
              },
            },
            {
              topic: "dojo",
              event: {
                _tag: "ToolActivityChanged",
                dojoId,
                seq: 4,
                id: "t1",
                label: "Searched the web for tartine",
                status: "done",
              },
            },
          ],
          response: {
            status: 200,
            body: {
              seq: 6,
              turn: "learner",
              items: [
                { kind: "message", role: "tutor", text: "Busco guías." },
                {
                  kind: "activity",
                  id: "t1",
                  label: "Searched the web for tartine",
                  status: "done",
                },
                { kind: "message", role: "tutor", text: "Encontré cinco." },
              ],
              queued: [],
              tutorWriting: false,
              previous: null,
            },
          },
        });
      }).pipe(Effect.provide(fakes())),
    );

    it.effect("should label a saved file by what it is when it is done", () =>
      Effect.gen(function* () {
        // Given
        yield* connect();
        yield* script([
          { _tag: "SessionStarted", nativeId: SessionNativeId.make("n1") },
          {
            _tag: "ToolActivity",
            toolUseId: "t2",
            tool: "Write",
            input: RESOURCES,
            status: "running",
          },
          {
            _tag: "ToolActivity",
            toolUseId: "t2",
            tool: "Write",
            input: RESOURCES,
            status: "done",
          },
          { _tag: "TurnEnded", reason: "completed" },
        ]);
        const dojoId = yield* createDojo("pan de masa madre");
        yield* InMemoryClientEventRepository.awaitPublished(4);

        // When
        const response = yield* getTranscriptController({ dojoId });

        // Then
        expect(response).toEqual({
          status: 200,
          body: {
            seq: 4,
            turn: "learner",
            items: [{ kind: "activity", id: "t2", label: "Resources saved", status: "done" }],
            queued: [],
            tutorWriting: false,
            previous: null,
          },
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given the tutor writes its notes", () => {
    it.effect("should leave no trace of it in the transcript", () =>
      Effect.gen(function* () {
        // Given
        yield* connect();
        yield* script([
          { _tag: "SessionStarted", nativeId: SessionNativeId.make("n1") },
          { _tag: "ToolActivity", toolUseId: "t3", tool: "Write", input: NOTES, status: "running" },
          { _tag: "ToolActivity", toolUseId: "t3", tool: "Write", input: NOTES, status: "done" },
          { _tag: "TextDelta", text: "Listo." },
          { _tag: "TurnEnded", reason: "completed" },
        ]);
        const dojoId = yield* createDojo("pan de masa madre");
        const published = yield* InMemoryClientEventRepository.awaitPublished(3);

        // When
        const response = yield* getTranscriptController({ dojoId });

        // Then
        expect({ pushed: published.map(({ event }) => event), response }).toEqual({
          pushed: [
            { _tag: "SessionStarted", dojoId, seq: 1 },
            { _tag: "TutorTextDelta", dojoId, seq: 2, text: "Listo." },
            { _tag: "TurnChanged", dojoId, seq: 3, turn: "learner" },
          ],
          response: {
            status: 200,
            body: {
              seq: 3,
              turn: "learner",
              items: [{ kind: "message", role: "tutor", text: "Listo." }],
              queued: [],
              tutorWriting: false,
              previous: null,
            },
          },
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given lesson 1's session and a later live one", () => {
    it.effect("should read lesson 1's session on the learner's turn, with a row for each day", () =>
      Effect.gen(function* () {
        // Given
        yield* seedSessions();

        // When
        const response = yield* getTranscriptController({ dojoId: RUST, sessionId: S1 });

        // Then
        expect(response).toEqual({
          status: 200,
          body: {
            seq: 6,
            turn: "learner",
            items: [
              { kind: "date", at: "2026-12-20T12:00:00.000Z" },
              { kind: "message", role: "tutor", text: "Te propongo moves." },
              { kind: "message", role: "learner", text: "Vale." },
              { kind: "date", at: "2026-12-21T12:00:00.000Z" },
              { kind: "event", text: "Lesson 1 finished" },
              { kind: "message", role: "tutor", text: "Hoy has entendido los moves." },
            ],
            queued: [],
            tutorWriting: false,
            previous: null,
          },
        });
      }).pipe(Effect.provide(fakes())),
    );

    it.effect(
      "should read the live session without a session id, naming lesson 1's before it",
      () =>
        Effect.gen(function* () {
          // Given
          yield* seedSessions();

          // When
          const response = yield* getTranscriptController({ dojoId: RUST });

          // Then
          expect(response).toEqual({
            status: 200,
            body: {
              seq: 7,
              turn: "learner",
              items: [{ kind: "message", role: "tutor", text: "Te propongo borrowing." }],
              queued: [],
              tutorWriting: true,
              previous: { sessionId: S1, lesson: 1, messages: 3 },
            },
          });
        }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given lesson 1's session of 9 messages among its other events, and lesson 2's live", () => {
    it.effect(
      "should count only the learner's and the tutor's messages of lesson 1's session",
      () =>
        Effect.gen(function* () {
          // Given
          yield* seedNineMessages();

          // When
          const response = yield* getTranscriptController({ dojoId: RUST });

          // Then
          expect((response.body as { previous: unknown }).previous).toEqual({
            sessionId: S1,
            lesson: 1,
            messages: 9,
          });
        }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given sessions for lessons 1 and 2, and the live one of lesson 3", () => {
    it.effect("should name only lesson 2's session before it", () =>
      Effect.gen(function* () {
        // Given
        yield* seedThreeLessons();

        // When
        const response = yield* getTranscriptController({ dojoId: RUST });

        // Then
        expect((response.body as { previous: unknown }).previous).toEqual({
          sessionId: S2,
          lesson: 2,
          messages: 2,
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given the Dojo's first session, which published lesson 1", () => {
    it.effect("should name no session before it", () =>
      Effect.gen(function* () {
        // Given
        yield* seedFirstSession();

        // When
        const response = yield* getTranscriptController({ dojoId: RUST });

        // Then
        expect(response).toEqual({
          status: 200,
          body: {
            seq: 1,
            turn: "learner",
            items: [{ kind: "message", role: "tutor", text: "Te propongo moves." }],
            queued: [],
            tutorWriting: true,
            previous: null,
          },
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a session of another Dojo", () => {
    it.effect("should fail to read it as not found", () =>
      Effect.gen(function* () {
        // Given
        yield* seedSessions();

        // When
        const response = yield* getTranscriptController({ dojoId: RUST, sessionId: ELSEWHERE });

        // Then
        expect(response).toEqual({ status: 404, body: { _tag: "SessionNotFound" } });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a session id that is not one", () => {
    it.effect("should fail as an invalid request", () =>
      Effect.gen(function* () {
        // Given
        yield* seedSessions();

        // When
        const response = yield* getTranscriptController({ dojoId: RUST, sessionId: "../s1" });

        // Then
        expect(response).toEqual({ status: 400, body: { _tag: "InvalidRequest" } });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given an unknown Dojo", () => {
    it.effect("should fail to read it", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = "9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d";

        // When
        const response = yield* getTranscriptController({ dojoId });

        // Then
        expect(response).toEqual({ status: 404, body: { _tag: "DojoNotFound" } });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a Dojo id that is not one", () => {
    it.effect("should fail to read it", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = "../rust";

        // When
        const response = yield* getTranscriptController({ dojoId });

        // Then
        expect(response).toEqual({ status: 400, body: { _tag: "InvalidRequest" } });
      }).pipe(Effect.provide(fakes())),
    );
  });
});

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");
const S1 = SessionId.make("5b8f7c1e-2d3a-4b6c-9e8f-1a2b3c4d5e6f");
const S2 = SessionId.make("6c9a8d2f-3e4b-4c7d-8f9a-2b3c4d5e6f7a");
const ELSEWHERE = SessionId.make("7d0b9e3a-4f5c-4d8e-9a0b-3c4d5e6f7a8b");

// Lesson 1's session over two days, then lesson 2's, live; another Dojo's session in between.
const seedSessions = Effect.fn(function* () {
  yield* InMemoryDojoRepository.InMemoryDojoStore.use((store) =>
    Ref.set(store.dojos, [
      DojoMother.create({
        id: RUST,
        liveSession: Option.some(new LiveSession({ id: S2, nativeId: Option.none() })),
      }),
    ]),
  );
  yield* InMemoryLessonProgressRepository.InMemoryLessonProgressStore.use((store) =>
    Ref.set(
      store.progress,
      new Map([[RUST, [LessonProgressMother.create({ sessionId: S1, finished: true })]]]),
    ),
  );
  const other = DojoId.make("1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d");
  yield* InMemoryTranscriptRepository.InMemoryTranscriptStore.use((store) =>
    Ref.set(store.lines, [
      stored(RUST, S1, 1, "2026-12-20T12:00:00Z", {
        _tag: "TutorTextDelta",
        text: "Te propongo moves.",
      }),
      stored(RUST, S1, 2, "2026-12-20T12:01:00Z", { _tag: "TurnChanged", turn: "learner" }),
      stored(RUST, S1, 3, "2026-12-20T12:05:00Z", { _tag: "LearnerMessage", text: "Vale." }),
      stored(RUST, S1, 4, "2026-12-21T12:00:00Z", {
        _tag: "LessonFinished",
        number: LessonNumber.make(1),
        text: "{}",
      }),
      stored(other, ELSEWHERE, 1, "2026-12-21T12:00:00Z", {
        _tag: "TutorTextDelta",
        text: "Hola.",
      }),
      stored(RUST, S1, 5, "2026-12-21T12:02:00Z", {
        _tag: "TutorTextDelta",
        text: "Hoy has entendido los moves.",
      }),
      stored(RUST, S1, 6, "2026-12-21T12:03:00Z", { _tag: "TurnChanged", turn: "learner" }),
      stored(RUST, S2, 7, "2026-12-21T12:10:00Z", {
        _tag: "TutorTextDelta",
        text: "Te propongo borrowing.",
      }),
    ]),
  );
});

const S3 = SessionId.make("8e1c0f4b-5a6d-4e9f-8b1c-4d5e6f7a8b9c");

const QUEUED = QueuedMessageId.make("9f2d1a5c-6b7e-4f0a-9c2d-5e6f7a8b9c0d");

// Lesson 1's session holds 9 messages, between a tool's line, a failure, a deleted queued
// message and the line that the lesson finished; lesson 2's session is live, being agreed.
const seedNineMessages = Effect.fn(function* () {
  yield* seedDojo(S2, [LessonProgressMother.create({ sessionId: S1, finished: true })]);
  const at = "2026-12-20T12:00:00Z";
  const events: ReadonlyArray<TranscriptEntry["event"]> = [
    { _tag: "TutorTextDelta", text: "Te propongo moves." },
    { _tag: "TurnChanged", turn: "learner" },
    { _tag: "LearnerMessage", text: "Vale." },
    { _tag: "TurnChanged", turn: "tutor" },
    { _tag: "ToolActivity", id: "t1", label: "Wrote lesson 1", status: "done" },
    { _tag: "TutorTextDelta", text: "Lista." },
    { _tag: "TurnFailed", failure: "connection", retryAt: Option.none() },
    { _tag: "LearnerMessage", text: "¿Sigues?" },
    { _tag: "TurnChanged", turn: "tutor" },
    { _tag: "TutorTextDelta", text: "Sí." },
    { _tag: "MessageQueued", id: QUEUED, text: "Espera", from: "learner" },
    { _tag: "QueuedMessageDeleted", id: QUEUED },
    { _tag: "TurnChanged", turn: "learner" },
    { _tag: "LearnerMessage", text: "¿Y Copy?" },
    { _tag: "TutorTextDelta", text: "Copy copia." },
    { _tag: "LessonFinished", number: LessonNumber.make(1), text: "{}" },
    { _tag: "TutorTextDelta", text: "Bien." },
    { _tag: "TurnChanged", turn: "learner" },
    { _tag: "LearnerMessage", text: "Gracias." },
  ];
  yield* seedLines(events.map((event, index) => stored(RUST, S1, index + 1, at, event)));
});

const seedThreeLessons = Effect.fn(function* () {
  yield* seedDojo(S3, [
    LessonProgressMother.create({ number: LessonNumber.make(1), sessionId: S1, finished: true }),
    LessonProgressMother.create({ number: LessonNumber.make(2), sessionId: S2, finished: true }),
    LessonProgressMother.create({ number: LessonNumber.make(3), sessionId: S3 }),
  ]);
  const at = "2026-12-20T12:00:00Z";
  yield* seedLines([
    stored(RUST, S1, 1, at, { _tag: "TutorTextDelta", text: "Te propongo moves." }),
    stored(RUST, S2, 2, at, { _tag: "TutorTextDelta", text: "Te propongo borrowing." }),
    stored(RUST, S2, 3, at, { _tag: "LearnerMessage", text: "Vale." }),
    stored(RUST, S3, 4, at, { _tag: "TutorTextDelta", text: "Te propongo lifetimes." }),
  ]);
});

const seedFirstSession = Effect.fn(function* () {
  yield* seedDojo(S1, [LessonProgressMother.create({ sessionId: S1 })]);
  yield* seedLines([
    stored(RUST, S1, 1, "2026-12-20T12:00:00Z", {
      _tag: "TutorTextDelta",
      text: "Te propongo moves.",
    }),
  ]);
});

const seedDojo = Effect.fn(function* (
  live: SessionId,
  lessons: ReadonlyArray<ReturnType<typeof LessonProgressMother.create>>,
) {
  yield* InMemoryDojoRepository.InMemoryDojoStore.use((store) =>
    Ref.set(store.dojos, [
      DojoMother.create({
        id: RUST,
        liveSession: Option.some(new LiveSession({ id: live, nativeId: Option.none() })),
      }),
    ]),
  );
  yield* InMemoryLessonProgressRepository.InMemoryLessonProgressStore.use((store) =>
    Ref.set(store.progress, new Map([[RUST, lessons]])),
  );
});

const seedLines = Effect.fn(function* (lines: ReadonlyArray<ReturnType<typeof stored>>) {
  yield* InMemoryTranscriptRepository.InMemoryTranscriptStore.use((store) =>
    Ref.set(store.lines, lines),
  );
});

function stored(
  dojoId: DojoId,
  sessionId: SessionId,
  seq: number,
  at: string,
  event: TranscriptEntry["event"],
) {
  return {
    dojoId,
    sessionId,
    entry: new TranscriptEntry({ seq: Seq.make(seq), at: DateTime.makeUnsafe(at), event }),
  };
}

function fakes() {
  return SessionSupervisor.layer.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        InMemoryDojoRepository.layer,
        InMemoryTranscriptRepository.layer,
        InMemoryProviderRepository.layer,
        InMemoryConnectionRepository.layer,
        InMemoryClientEventRepository.layer,
        InMemoryLearningRecordRepository.layer,
        InMemoryMissionRepository.layer,
        InMemoryMcpServerRepository.layer,
        InMemoryLessonProgressRepository.layer,
      ),
    ),
  );
}

function fsFakes(folder: string) {
  return SessionSupervisor.layer.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        FsTranscriptRepository.layer.pipe(
          Layer.provideMerge(FsDojoRepository.layer({ root: folder })),
        ),
        InMemoryProviderRepository.layer,
        InMemoryConnectionRepository.layer,
        InMemoryClientEventRepository.layer,
        InMemoryLearningRecordRepository.layer,
        InMemoryMissionRepository.layer,
        InMemoryMcpServerRepository.layer,
        InMemoryLessonProgressRepository.layer,
      ),
    ),
  );
}

const connect = Effect.fn(function* () {
  const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore;
  yield* Ref.set(
    connections.connection,
    new Connection({ inUse: Option.some("claude-code"), apiKey: Option.none() }),
  );
});

const script = Effect.fn(function* (events: ReadonlyArray<ProviderEvent>) {
  const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
  yield* provider.script(events);
});

const createDojo = Effect.fn(function* (topic: string) {
  const response = yield* createDojoController({ topic });
  return DojoId.make((response.body as DojoDto).id);
});

function liveSessionId(liveSession: Option.Option<LiveSession> | undefined) {
  return Option.getOrThrow(liveSession ?? Option.none()).id;
}

function line(
  dojoId: DojoId,
  sessionId: LiveSession["id"],
  seq: number,
  event: TranscriptEntry["event"],
) {
  return {
    dojoId,
    sessionId,
    entry: new TranscriptEntry({
      seq: Seq.make(seq),
      at: AT,
      event,
    }),
  };
}

function temporaryFolder() {
  return Effect.acquireRelease(
    Effect.promise(() => mkdtemp(join(tmpdir(), "dojo-transcript-"))),
    (folder) => Effect.promise(() => rm(folder, { recursive: true, force: true })),
  );
}
