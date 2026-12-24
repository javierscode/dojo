import { ApiKey, type DojoDto, DojoId, type SendMessageQueuedResponseDto } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { DateTime, Effect, Layer, Option, Redacted, Ref } from "effect";
import { TestClock } from "effect/testing";
import * as SessionSupervisor from "@/application/supervisors/session/session.supervisor";
import { Connection } from "@/domain/entities/connection.entity";
import type { ProviderEvent } from "@/domain/repositories/provider.repository";
import type { Credentials } from "@/domain/value-objects/credentials.vo";
import { SessionNativeId } from "@/domain/value-objects/session-native-id.vo";
import * as InMemoryClientEventRepository from "@/infrastructure/repositories/client-event/in-memory-client-event.repository";
import * as InMemoryLearningRecordRepository from "@/infrastructure/repositories/files/in-memory-learning-record.repository";
import * as InMemoryMissionRepository from "@/infrastructure/repositories/files/in-memory-mission.repository";
import * as InMemoryMcpServerRepository from "@/infrastructure/repositories/mcp-server/in-memory-mcp-server.repository";
import * as InMemoryLessonProgressRepository from "@/infrastructure/repositories/lesson/in-memory-lesson-progress.repository";
import * as InMemoryConnectionRepository from "@/infrastructure/repositories/connection/in-memory-connection.repository";
import * as InMemoryDojoRepository from "@/infrastructure/repositories/dojo/in-memory-dojo.repository";
import * as InMemoryProviderRepository from "@/infrastructure/repositories/provider/in-memory-provider.repository";
import * as InMemoryTranscriptRepository from "@/infrastructure/repositories/transcript/in-memory-transcript.repository";
import { createDojoController } from "@/infrastructure/controllers/dojo/create-dojo.controller";
import { sendMessageController } from "@/infrastructure/controllers/session/send-message.controller";
import { useConnectionController } from "./use-connection.controller";

describe("useConnectionController", () => {
  describe("given a valid request", () => {
    it.effect("should re-check the stored key and put it in use", () =>
      Effect.gen(function* () {
        // Given
        const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore;
        yield* Ref.set(
          connections.connection,
          new Connection({
            inUse: Option.some("claude-code"),
            apiKey: Option.some(Redacted.make(ApiKey.make("sk-ant-good"))),
          }),
        );
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
        yield* Ref.set(provider.answers["api-key"], "passed");

        // When
        const response = yield* useConnectionController({ method: "api-key" });

        // Then
        expect(response).toEqual({ status: 200, body: { inUse: "api-key", hasApiKey: true } });
        expect(yield* sideEffects()).toEqual({
          connection: { inUse: Option.some("api-key"), apiKey: Option.some("sk-ant-good") },
          checks: [{ method: "api-key", apiKey: "sk-ant-good" }],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given no stored key", () => {
    it.effect("should fail to use the API key, without checking anything", () =>
      Effect.gen(function* () {
        // Given
        const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore;
        yield* Ref.set(
          connections.connection,
          new Connection({ inUse: Option.some("claude-code"), apiKey: Option.none() }),
        );

        // When
        const response = yield* useConnectionController({ method: "api-key" });

        // Then
        expect(response).toEqual({ status: 422, body: { _tag: "NoApiKey" } });
        expect(yield* sideEffects()).toEqual({
          connection: { inUse: Option.some("claude-code"), apiKey: Option.none() },
          checks: [],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a stored key Anthropic now rejects", () => {
    it.effect("should fail to use the API key, changing nothing", () =>
      Effect.gen(function* () {
        // Given
        const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore;
        yield* Ref.set(
          connections.connection,
          new Connection({
            inUse: Option.some("claude-code"),
            apiKey: Option.some(Redacted.make(ApiKey.make("sk-ant-revoked"))),
          }),
        );
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
        yield* Ref.set(provider.answers["api-key"], "invalid-key");

        // When
        const response = yield* useConnectionController({ method: "api-key" });

        // Then
        expect(response).toEqual({ status: 422, body: { _tag: "InvalidApiKey" } });
        expect(yield* sideEffects()).toEqual({
          connection: { inUse: Option.some("claude-code"), apiKey: Option.some("sk-ant-revoked") },
          checks: [{ method: "api-key", apiKey: "sk-ant-revoked" }],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given the Claude Code login, whose check the client already ran", () => {
    it.effect("should put it in use without checking it again, keeping the key", () =>
      Effect.gen(function* () {
        // Given
        const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore;
        yield* Ref.set(
          connections.connection,
          new Connection({
            inUse: Option.some("api-key"),
            apiKey: Option.some(Redacted.make(ApiKey.make("sk-ant-good"))),
          }),
        );

        // When
        const response = yield* useConnectionController({ method: "claude-code" });

        // Then
        expect(response).toEqual({ status: 200, body: { inUse: "claude-code", hasApiKey: true } });
        expect(yield* sideEffects()).toEqual({
          connection: { inUse: Option.some("claude-code"), apiKey: Option.some("sk-ant-good") },
          checks: [],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given the Claude Code login and a stored connection that cannot be read", () => {
    it.effect("should put the login in use over it", () =>
      Effect.gen(function* () {
        // Given
        // the stored connection fails every read

        // When
        const response = yield* useConnectionController({ method: "claude-code" });

        // Then
        expect(response).toEqual({ status: 200, body: { inUse: "claude-code", hasApiKey: false } });
        expect(yield* sideEffects()).toEqual({
          connection: { inUse: Option.some("claude-code"), apiKey: Option.none() },
          checks: [],
        });
      }).pipe(Effect.provide(unreadableFakes())),
    );
  });

  describe("given the API key and a stored connection that cannot be read", () => {
    it.effect("should fail to use the API key, changing nothing", () =>
      Effect.gen(function* () {
        // Given
        // the stored connection fails every read

        // When
        const response = yield* useConnectionController({ method: "api-key" });

        // Then
        expect(response).toEqual({ status: 500, body: { _tag: "InternalError" } });
        expect(yield* sideEffects()).toEqual({
          connection: { inUse: Option.none(), apiKey: Option.none() },
          checks: [],
        });
      }).pipe(Effect.provide(unreadableFakes())),
    );
  });

  describe("given a method Dojo does not offer", () => {
    it.effect("should fail to use it", () =>
      Effect.gen(function* () {
        // Given
        // the fakes start empty

        // When
        const response = yield* useConnectionController({ method: "claude-ai" });

        // Then
        expect(response).toEqual({ status: 400, body: { _tag: "InvalidRequest" } });
        expect(yield* sideEffects()).toEqual({
          connection: { inUse: Option.none(), apiKey: Option.none() },
          checks: [],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a Dojo on the Claude Code login, on the learner's turn", () => {
    it.effect("should close its session and resume it with the API key on the next send", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* dojoOnTheLoginWhoseTutorWorks();
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
        yield* provider.emit([{ _tag: "TurnEnded", reason: "completed" }]);
        yield* InMemoryClientEventRepository.awaitPublished(3);

        // When
        yield* useConnectionController({ method: "api-key" });
        const closedOnSwitch = yield* closedSessions();
        yield* sendMessageController({ dojoId, segments: [{ _tag: "Text", text: "¿Y ahora?" }] });

        // Then
        expect({ closedOnSwitch, sessions: yield* openedSessions() }).toEqual({
          closedOnSwitch: [true],
          sessions: [
            { resume: Option.none(), credentials: { method: "claude-code" }, closed: true },
            {
              resume: Option.some("n1"),
              credentials: { method: "api-key", apiKey: "sk-ant-good" },
              closed: false,
            },
          ],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a Dojo on the Claude Code login whose tutor is working", () => {
    it.effect("should keep its session open until the turn ends, then resume it with the key", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* dojoOnTheLoginWhoseTutorWorks();
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;

        // When
        yield* useConnectionController({ method: "api-key" });
        const closedOnSwitch = yield* closedSessions();
        yield* provider.emit([{ _tag: "TurnEnded", reason: "completed" }]);
        yield* InMemoryClientEventRepository.awaitPublished(3);
        const closedAfterTurn = yield* settledClosedSessions([true]);
        yield* sendMessageController({ dojoId, segments: [{ _tag: "Text", text: "¿Y ahora?" }] });

        // Then
        expect({ closedOnSwitch, closedAfterTurn, sessions: yield* openedSessions() }).toEqual({
          closedOnSwitch: [false],
          closedAfterTurn: [true],
          sessions: [
            { resume: Option.none(), credentials: { method: "claude-code" }, closed: true },
            {
              resume: Option.some("n1"),
              credentials: { method: "api-key", apiKey: "sk-ant-good" },
              closed: false,
            },
          ],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a message queued while the tutor works", () => {
    it.effect("should send it once the turn ends, on a session with the API key", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* dojoOnTheLoginWhoseTutorWorks();
        yield* sendMessageController({
          dojoId,
          segments: [{ _tag: "Text", text: "Y en no_std?" }],
        });
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;

        // When
        yield* useConnectionController({ method: "api-key" });
        yield* provider.emit([{ _tag: "TurnEnded", reason: "completed" }]);
        yield* InMemoryClientEventRepository.awaitPublished(6);

        // Then
        expect(
          (yield* provider.sessions).map(({ spec, sends, closed }) => ({
            resume: spec.resume,
            credentials: observeCredentials(spec.credentials),
            sends,
            closed,
          })),
        ).toEqual([
          {
            resume: Option.none(),
            credentials: { method: "claude-code" },
            sends: [[KICKOFF]],
            closed: true,
          },
          {
            resume: Option.some("n1"),
            credentials: { method: "api-key", apiKey: "sk-ant-good" },
            sends: [[{ text: "Y en no_std?" }]],
            closed: false,
          },
        ]);
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a message queued while the tutor works, and no session can open after", () => {
    it.effect("should fail the turn as a lost connection, holding the message for Try again", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* dojoOnTheLoginWhoseTutorWorks();
        const queued = yield* sendMessageController({
          dojoId,
          segments: [{ _tag: "Text", text: "Y en no_std?" }],
        });
        const id = (queued.body as SendMessageQueuedResponseDto).queued.id;
        yield* useConnectionController({ method: "api-key" });
        const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore;
        yield* Ref.set(
          connections.connection,
          new Connection({ inUse: Option.none(), apiKey: Option.none() }),
        );
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;

        // When
        yield* provider.emit([{ _tag: "TurnEnded", reason: "completed" }]);
        yield* InMemoryClientEventRepository.awaitPublished(5);

        // Then
        const transcript = yield* InMemoryTranscriptRepository.InMemoryTranscriptStore;
        expect({
          sessions: yield* openedSessions(),
          transcript: (yield* Ref.get(transcript.lines)).map((line) => line.entry.event),
        }).toEqual({
          sessions: [
            { resume: Option.none(), credentials: { method: "claude-code" }, closed: true },
          ],
          transcript: [
            { _tag: "SessionStarted", nativeId: "n1" },
            { _tag: "TutorTextDelta", text: "Hola" },
            { _tag: "MessageQueued", id, text: "Y en no_std?", from: "learner" },
            { _tag: "TurnChanged", turn: "learner" },
            { _tag: "TurnFailed", failure: "connection", retryAt: Option.none() },
          ],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a working tutor whose resume Claude lost after the connection changed", () => {
    it.effect("should start fresh on the connection in use, and keep that session open", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* dojoOnTheLoginWhoseTutorWorks();
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
        yield* provider.emit([{ _tag: "TurnEnded", reason: "completed" }]);
        yield* InMemoryClientEventRepository.awaitPublished(3);
        yield* useConnectionController({ method: "api-key" });
        yield* sendMessageController({ dojoId, segments: [{ _tag: "Text", text: "¿Y ahora?" }] });

        // When
        yield* useConnectionController({ method: "claude-code" });
        yield* provider.emit([{ _tag: "ResumeFailed" }]);
        yield* settledClosedSessions([true, true, false]);
        yield* provider.emit([
          { _tag: "SessionStarted", nativeId: SessionNativeId.make("n3") },
          { _tag: "TurnEnded", reason: "completed" },
        ]);
        yield* InMemoryClientEventRepository.awaitPublished(7);

        // Then
        expect(
          (yield* provider.sessions).map(({ spec, sends, closed }) => ({
            resume: spec.resume,
            credentials: observeCredentials(spec.credentials),
            sends,
            closed,
          })),
        ).toEqual([
          {
            resume: Option.none(),
            credentials: { method: "claude-code" },
            sends: [[KICKOFF]],
            closed: true,
          },
          {
            resume: Option.some("n1"),
            credentials: { method: "api-key", apiKey: "sk-ant-good" },
            sends: [[{ text: "¿Y ahora?" }]],
            closed: true,
          },
          {
            resume: Option.none(),
            credentials: { method: "claude-code" },
            sends: [
              [REJOIN, { text: "Earlier conversation:\n\nTutor: Hola" }, { text: "¿Y ahora?" }],
            ],
            closed: false,
          },
        ]);
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given Anthropic cannot be reached", () => {
    it.effect("should fail to use the API key", () =>
      Effect.gen(function* () {
        // Given
        const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore;
        yield* Ref.set(
          connections.connection,
          new Connection({
            inUse: Option.none(),
            apiKey: Option.some(Redacted.make(ApiKey.make("sk-ant-good"))),
          }),
        );

        // When
        const response = yield* useConnectionController({ method: "api-key" });

        // Then
        expect(response).toEqual({ status: 500, body: { _tag: "InternalError" } });
      }).pipe(
        Effect.provide(
          SessionSupervisor.layer.pipe(
            Layer.provideMerge(
              Layer.mergeAll(
                InMemoryDojoRepository.layer,
                InMemoryTranscriptRepository.layer,
                InMemoryProviderRepository.layerFailing,
                InMemoryConnectionRepository.layer,
                InMemoryClientEventRepository.layer,
                InMemoryLearningRecordRepository.layer,
                InMemoryMissionRepository.layer,
                InMemoryMcpServerRepository.layer,
                InMemoryLessonProgressRepository.layer,
              ),
            ),
          ),
        ),
      ),
    );
  });
});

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

function unreadableFakes() {
  return SessionSupervisor.layer.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        InMemoryDojoRepository.layer,
        InMemoryTranscriptRepository.layer,
        InMemoryProviderRepository.layer,
        InMemoryConnectionRepository.layerUnreadable,
        InMemoryClientEventRepository.layer,
        InMemoryLearningRecordRepository.layer,
        InMemoryMissionRepository.layer,
        InMemoryMcpServerRepository.layer,
        InMemoryLessonProgressRepository.layer,
      ),
    ),
  );
}

// Session n1, whose tutor is still writing its first reply, with a working key stored beside the
// login in use.
const dojoOnTheLoginWhoseTutorWorks = Effect.fn(function* () {
  yield* TestClock.setTime(DateTime.makeUnsafe("2026-12-20T12:00:00Z").epochMilliseconds);
  const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore;
  yield* Ref.set(
    connections.connection,
    new Connection({
      inUse: Option.some("claude-code"),
      apiKey: Option.some(Redacted.make(ApiKey.make("sk-ant-good"))),
    }),
  );
  const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
  yield* Ref.set(provider.answers["api-key"], "passed");
  yield* provider.script(OPEN_TURN);
  const response = yield* createDojoController({ topic: "Rust para firmware" });
  yield* InMemoryClientEventRepository.awaitPublished(2);
  return DojoId.make((response.body as DojoDto).id);
});

const KICKOFF = {
  text: "Today is 2026-12-20. This is the learner's first session, so there are no earlier lessons.\nThe learner wants to learn: Rust para firmware",
};

const OPEN_TURN: ReadonlyArray<ProviderEvent> = [
  { _tag: "SessionStarted", nativeId: SessionNativeId.make("n1") },
  { _tag: "TextDelta", text: "Hola" },
];

const openedSessions = Effect.fn(function* () {
  const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
  return (yield* provider.sessions).map(({ spec, closed }) => ({
    resume: spec.resume,
    credentials: observeCredentials(spec.credentials),
    closed,
  }));
});

const closedSessions = Effect.fn(function* () {
  const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
  return (yield* provider.sessions).map((session) => session.closed);
});

// The supervisor consumes the session on a fiber of its own, so the test lets it run.
const settledClosedSessions = Effect.fn(function* (expected: ReadonlyArray<boolean>) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const closed = yield* closedSessions();
    if (closed.join() === expected.join()) return closed;
    yield* Effect.yieldNow;
  }
  return yield* closedSessions();
});

// toEqual sees nothing inside a Redacted, so keys are compared in clear.
const sideEffects = Effect.fn(function* () {
  const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore;
  const connection = yield* Ref.get(connections.connection);
  const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
  return {
    connection: { inUse: connection.inUse, apiKey: Option.map(connection.apiKey, Redacted.value) },
    checks: (yield* Ref.get(provider.checks)).map(observeCredentials),
  };
});

function observeCredentials(credentials: Credentials) {
  return credentials.method === "api-key"
    ? { method: credentials.method, apiKey: Redacted.value(credentials.apiKey) }
    : credentials;
}

const REJOIN = {
  text: "Today is 2026-12-20. Your earlier session with this learner was lost; the conversation so far follows.\nThe learner wants to learn: Rust para firmware",
};
