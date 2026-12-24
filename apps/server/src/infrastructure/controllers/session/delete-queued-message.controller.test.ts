import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  type DojoDto,
  DojoId,
  QueuedMessageId,
  type SendMessageQueuedResponseDto,
  Seq,
} from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { DateTime, Effect, Layer, Option, Ref, SubscriptionRef } from "effect";
import { TestClock } from "effect/testing";
import * as SessionSupervisor from "@/application/supervisors/session/session.supervisor";
import { Connection } from "@/domain/entities/connection.entity";
import { TranscriptEntry } from "@/domain/entities/transcript-entry.entity";
import { DojoRepository } from "@/domain/repositories/dojo.repository";
import type { ProviderEvent } from "@/domain/repositories/provider.repository";
import { TranscriptRepository } from "@/domain/repositories/transcript.repository";
import { SessionNativeId } from "@/domain/value-objects/session-native-id.vo";
import * as InMemoryClientEventRepository from "@/infrastructure/repositories/client-event/in-memory-client-event.repository";
import * as InMemoryLearningRecordRepository from "@/infrastructure/repositories/files/in-memory-learning-record.repository";
import * as InMemoryMissionRepository from "@/infrastructure/repositories/files/in-memory-mission.repository";
import * as InMemoryMcpServerRepository from "@/infrastructure/repositories/mcp-server/in-memory-mcp-server.repository";
import * as InMemoryLessonProgressRepository from "@/infrastructure/repositories/lesson/in-memory-lesson-progress.repository";
import * as InMemoryConnectionRepository from "@/infrastructure/repositories/connection/in-memory-connection.repository";
import * as FsDojoRepository from "@/infrastructure/repositories/dojo/fs-dojo.repository";
import * as InMemoryDojoRepository from "@/infrastructure/repositories/dojo/in-memory-dojo.repository";
import * as InMemoryProviderRepository from "@/infrastructure/repositories/provider/in-memory-provider.repository";
import * as FsTranscriptRepository from "@/infrastructure/repositories/transcript/fs-transcript.repository";
import * as InMemoryTranscriptRepository from "@/infrastructure/repositories/transcript/in-memory-transcript.repository";
import { createDojoController } from "@/infrastructure/controllers/dojo/create-dojo.controller";
import { deleteQueuedMessageController } from "./delete-queued-message.controller";
import { sendMessageController } from "./send-message.controller";

describe("deleteQueuedMessageController", () => {
  describe("given a valid request for a queued message", () => {
    it.effect("should delete it", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* workingDojo();
        const id = yield* queue(dojoId, "a");

        // When
        const response = yield* deleteQueuedMessageController({ dojoId, id });

        // Then
        const clientEvents = yield* InMemoryClientEventRepository.InMemoryClientEventStore;
        expect({
          response,
          transcript: (yield* transcript()).slice(2),
          pushed: (yield* SubscriptionRef.get(clientEvents.published)).slice(3),
        }).toEqual({
          response: { status: 200, body: {} },
          transcript: [
            entry(3, { _tag: "MessageQueued", id, text: "a", from: "learner" }),
            entry(4, { _tag: "QueuedMessageDeleted", id }),
          ],
          pushed: [{ topic: "dojo", event: { _tag: "QueuedMessageDeleted", dojoId, seq: 4, id } }],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a deleted message and another still queued", () => {
    it.effect("should send only the other when the turn ends", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* workingDojo();
        const a = yield* queue(dojoId, "a");
        const b = yield* queue(dojoId, "b");
        yield* deleteQueuedMessageController({ dojoId, id: a });

        // When
        yield* endTurn("completed", 8);

        // Then
        expect({ received: yield* received(), transcript: (yield* transcript()).slice(5) }).toEqual(
          {
            received: [[KICKOFF, { text: "b" }]],
            transcript: [
              entry(6, { _tag: "TurnChanged", turn: "learner" }),
              entry(7, { _tag: "QueuedMessageSent", id: b }),
              entry(8, { _tag: "TurnChanged", turn: "tutor" }),
            ],
          },
        );
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given the only queued message deleted", () => {
    it.effect("should leave the turn to the learner when the tutor's ends", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* workingDojo();
        const id = yield* queue(dojoId, "a");
        yield* deleteQueuedMessageController({ dojoId, id });

        // When
        yield* endTurn("completed", 5);

        // Then
        expect({ received: yield* received(), transcript: (yield* transcript()).slice(4) }).toEqual(
          {
            received: [[KICKOFF]],
            transcript: [entry(5, { _tag: "TurnChanged", turn: "learner" })],
          },
        );
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a message still queued when the app quit", () => {
    it.effect("should delete it after the relaunch", () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* temporaryFolder();
        const { dojoId, id } = yield* Effect.gen(function* () {
          const dojoId = yield* workingDojo();
          return { dojoId, id: yield* queue(dojoId, "a") };
        }).pipe(Effect.provide(fsFakes(folder)));

        // When
        const { response, transcript } = yield* Effect.gen(function* () {
          const response = yield* deleteQueuedMessageController({ dojoId, id });
          return { response, transcript: yield* transcriptOf(dojoId) };
        }).pipe(Effect.provide(fsFakes(folder)));

        // Then
        expect({
          response,
          transcript: transcript.map(({ seq, event }) => ({ seq, event })).slice(2),
        }).toEqual({
          response: { status: 200, body: {} },
          transcript: [
            { seq: 3, event: { _tag: "MessageQueued", id, text: "a", from: "learner" } },
            { seq: 4, event: { _tag: "TurnEnded", reason: "stopped-on-quit" } },
            { seq: 5, event: { _tag: "QueuedMessageDeleted", id } },
          ],
        });
      }),
    );
  });

  describe("given a queued message that already went", () => {
    it.effect("should fail to delete it", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* workingDojo();
        const id = yield* queue(dojoId, "a");
        yield* endTurn("completed", 6);

        // When
        const response = yield* deleteQueuedMessageController({ dojoId, id });

        // Then
        expect(response).toEqual({ status: 409, body: { _tag: "MessageAlreadySent" } });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given an unknown Dojo", () => {
    it.effect("should fail to delete", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = "9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d";

        // When
        const response = yield* deleteQueuedMessageController({
          dojoId,
          id: "5b1e2f3a-4c5d-4e6f-8a7b-9c0d1e2f3a4b",
        });

        // Then
        expect(response).toEqual({ status: 404, body: { _tag: "DojoNotFound" } });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given an id that is not one", () => {
    it.effect("should fail to delete", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* workingDojo();

        // When
        const response = yield* deleteQueuedMessageController({ dojoId, id: "../a" });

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

function temporaryFolder() {
  return Effect.acquireRelease(
    Effect.promise(() => mkdtemp(join(tmpdir(), "dojo-delete-queued-"))),
    (folder) => Effect.promise(() => rm(folder, { recursive: true, force: true })),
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

// The Dojo's live transcript, read back from its folder.
const transcriptOf = Effect.fn(function* (dojoId: DojoId) {
  const dojo = Option.getOrThrow(yield* (yield* DojoRepository).get(dojoId));
  const { id } = Option.getOrThrow(dojo.liveSession);
  return yield* (yield* TranscriptRepository).read(dojoId, id);
});

const transcript = Effect.fn(function* () {
  const store = yield* InMemoryTranscriptRepository.InMemoryTranscriptStore;
  return (yield* Ref.get(store.lines)).map((line) => line.entry);
});

function entry(seq: number, event: TranscriptEntry["event"]) {
  return new TranscriptEntry({ seq: Seq.make(seq), at: AT, event });
}
