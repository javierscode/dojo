import {
  type DojoDto,
  DojoId,
  QueuedMessageId,
  type SendMessageQueuedResponseDto,
  Seq,
} from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { DateTime, Effect, Layer, Option, Ref } from "effect";
import { TestClock } from "effect/testing";
import * as SessionSupervisor from "@/application/supervisors/session/session.supervisor";
import { Connection } from "@/domain/entities/connection.entity";
import { TranscriptEntry } from "@/domain/entities/transcript-entry.entity";
import type { ProviderEvent } from "@/domain/repositories/provider.repository";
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
import { sendMessageController } from "./send-message.controller";
import { stopTurnController } from "./stop-turn.controller";

describe("stopTurnController", () => {
  describe("given a valid request during the tutor's turn", () => {
    it.effect("should interrupt the turn, keeping what the tutor wrote", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* workingDojo();

        // When
        const response = yield* stopTurnController({ dojoId });

        // Then
        yield* InMemoryClientEventRepository.awaitPublished(3);
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
        expect({
          response,
          interrupted: (yield* provider.sessions).map((session) => session.interrupted),
          transcript: yield* transcript(),
        }).toEqual({
          response: { status: 200, body: {} },
          interrupted: [true],
          transcript: [
            entry(1, { _tag: "SessionStarted", nativeId: SessionNativeId.make("n1") }),
            entry(2, { _tag: "TutorTextDelta", text: "Hola" }),
            entry(3, { _tag: "TurnChanged", turn: "learner" }),
          ],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given messages queued during the tutor's turn", () => {
    it.effect("should send them at once", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* workingDojo();
        const a = yield* queue(dojoId, "a");
        const b = yield* queue(dojoId, "b");

        // When
        yield* stopTurnController({ dojoId });

        // Then
        yield* InMemoryClientEventRepository.awaitPublished(8);
        expect({ received: yield* received(), transcript: yield* transcript() }).toEqual({
          received: [[KICKOFF, { text: "a" }, { text: "b" }]],
          transcript: [
            entry(1, { _tag: "SessionStarted", nativeId: SessionNativeId.make("n1") }),
            entry(2, { _tag: "TutorTextDelta", text: "Hola" }),
            entry(3, { _tag: "MessageQueued", id: a, text: "a", from: "learner" }),
            entry(4, { _tag: "MessageQueued", id: b, text: "b", from: "learner" }),
            entry(5, { _tag: "TurnChanged", turn: "learner" }),
            entry(6, { _tag: "QueuedMessageSent", id: a }),
            entry(7, { _tag: "QueuedMessageSent", id: b }),
            entry(8, { _tag: "TurnChanged", turn: "tutor" }),
          ],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given the learner's turn", () => {
    it.effect("should fail to stop, leaving the session alone", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* workingDojo();
        yield* endTurn("completed", 3);

        // When
        const response = yield* stopTurnController({ dojoId });

        // Then
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
        expect({
          response,
          interrupted: (yield* provider.sessions).map((session) => session.interrupted),
        }).toEqual({
          response: { status: 409, body: { _tag: "TutorNotWorking" } },
          interrupted: [false],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given an unknown Dojo", () => {
    it.effect("should fail to stop", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = "9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d";

        // When
        const response = yield* stopTurnController({ dojoId });

        // Then
        expect(response).toEqual({ status: 404, body: { _tag: "DojoNotFound" } });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a Dojo id that is not one", () => {
    it.effect("should fail to stop", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = "../rust";

        // When
        const response = yield* stopTurnController({ dojoId });

        // Then
        expect(response).toEqual({ status: 400, body: { _tag: "InvalidRequest" } });
      }).pipe(Effect.provide(fakes())),
    );
  });
});

const AT = DateTime.makeUnsafe("2026-12-20T12:00:00Z");

const KICKOFF = {
  text: "Today is 2026-12-20. This is the learner's first session, so there are no earlier lessons.\nThe learner wants to learn: Rust para firmware",
};

// The tutor's first reply, still being written.
const OPEN_TURN: ReadonlyArray<ProviderEvent> = [
  { _tag: "SessionStarted", nativeId: SessionNativeId.make("n1") },
  { _tag: "TextDelta", text: "Hola" },
];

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

// A Dojo whose tutor is still writing its first reply.
const workingDojo = Effect.fn(function* () {
  yield* TestClock.setTime(AT.epochMilliseconds);
  const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore;
  yield* Ref.set(
    connections.connection,
    new Connection({ inUse: Option.some("claude-code"), apiKey: Option.none() }),
  );
  const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
  yield* provider.script(OPEN_TURN);
  const response = yield* createDojoController({ topic: "Rust para firmware" });
  yield* InMemoryClientEventRepository.awaitPublished(2);
  return DojoId.make((response.body as DojoDto).id);
});

const queue = Effect.fn(function* (dojoId: DojoId, text: string) {
  const response = yield* sendMessageController({ dojoId, segments: [{ _tag: "Text", text }] });
  return (
    (response.body as Partial<SendMessageQueuedResponseDto>).queued?.id ??
    QueuedMessageId.make("00000000-0000-4000-8000-000000000000")
  );
});

const endTurn = Effect.fn(function* (reason: "completed" | "interrupted", published: number) {
  const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
  yield* provider.emit([{ _tag: "TurnEnded", reason }]);
  yield* InMemoryClientEventRepository.awaitPublished(published);
});

const received = Effect.fn(function* () {
  const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
  return (yield* provider.sessions).map((session) => session.received);
});

const transcript = Effect.fn(function* () {
  const store = yield* InMemoryTranscriptRepository.InMemoryTranscriptStore;
  return (yield* Ref.get(store.lines)).map((line) => line.entry);
});

function entry(seq: number, event: TranscriptEntry["event"]) {
  return new TranscriptEntry({ seq: Seq.make(seq), at: AT, event });
}
