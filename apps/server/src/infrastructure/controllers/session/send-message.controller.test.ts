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
import * as SessionSupervisor from "../../../application/supervisors/session/session.supervisor";
import { Connection } from "../../../domain/entities/connection.entity";
import { TranscriptEntry } from "../../../domain/entities/transcript-entry.entity";
import type { ProviderEvent } from "../../../domain/repositories/provider.repository";
import { SessionNativeId } from "../../../domain/value-objects/session-native-id.vo";
import * as InMemoryClientEventRepository from "../../repositories/client-event/in-memory-client-event.repository";
import * as InMemoryConnectionRepository from "../../repositories/connection/in-memory-connection.repository";
import * as InMemoryDojoRepository from "../../repositories/dojo/in-memory-dojo.repository";
import * as InMemoryProviderRepository from "../../repositories/provider/in-memory-provider.repository";
import * as InMemoryTranscriptRepository from "../../repositories/transcript/in-memory-transcript.repository";
import { createDojoController } from "../dojo/create-dojo.controller";
import { sendMessageController } from "./send-message.controller";

const AT = DateTime.makeUnsafe("2026-12-20T12:00:00Z");

const KICKOFF = {
  text: "Today is 2026-12-20. This is the learner's first session, so there are no earlier lessons.\nThe learner wants to learn: Rust para firmware",
};

describe("sendMessageController", () => {
  describe("given a valid request on the learner's turn", () => {
    it.effect("should send the message to the tutor and keep it in the transcript", () =>
      Effect.gen(function* () {
        // Given
        yield* TestClock.setTime(AT.epochMilliseconds);
        yield* connect();
        yield* script([
          { _tag: "SessionStarted", nativeId: SessionNativeId.make("n1") },
          { _tag: "TextDelta", text: "Hola" },
          { _tag: "TextDelta", text: ", ¿para qué?" },
          { _tag: "TurnEnded", reason: "completed" },
        ]);
        const dojoId = yield* createDojo("Rust para firmware");
        yield* publishedOnce(4);

        // When
        const response = yield* sendMessageController({ dojoId, text: "Para un ESP32" });

        // Then
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
        const sessions = yield* provider.sessions;
        const transcript = yield* InMemoryTranscriptRepository.InMemoryTranscriptStore;
        const clientEvents = yield* InMemoryClientEventRepository.InMemoryClientEventStore;
        expect({
          response,
          received: sessions.map((session) => session.received),
          transcript: (yield* Ref.get(transcript.lines)).map((line) => line.entry),
          pushed: (yield* Ref.get(clientEvents.published)).slice(4),
        }).toEqual({
          response: { status: 200, body: { seq: 6 } },
          received: [[KICKOFF, { text: "Para un ESP32" }]],
          transcript: [
            entry(1, { _tag: "SessionStarted", nativeId: SessionNativeId.make("n1") }),
            entry(2, { _tag: "TutorTextDelta", text: "Hola" }),
            entry(3, { _tag: "TutorTextDelta", text: ", ¿para qué?" }),
            entry(4, { _tag: "TurnChanged", turn: "learner" }),
            entry(5, { _tag: "LearnerMessage", text: "Para un ESP32" }),
            entry(6, { _tag: "TurnChanged", turn: "tutor" }),
          ],
          pushed: [
            {
              topic: "dojo",
              event: { _tag: "LearnerMessage", dojoId, seq: 5, text: "Para un ESP32" },
            },
            { topic: "dojo", event: { _tag: "TurnChanged", dojoId, seq: 6, turn: "tutor" } },
          ],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given the tutor's turn is still open", () => {
    it.effect("should queue the message, keeping it from the tutor", () =>
      Effect.gen(function* () {
        // Given
        yield* TestClock.setTime(AT.epochMilliseconds);
        yield* connect();
        yield* script(OPEN_TURN);
        const dojoId = yield* createDojo("Rust para firmware");
        yield* publishedOnce(2);

        // When
        const response = yield* sendMessageController({ dojoId, text: "Y en no_std?" });

        // Then
        const id = queuedIdOf(response);
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
        const transcript = yield* InMemoryTranscriptRepository.InMemoryTranscriptStore;
        const clientEvents = yield* InMemoryClientEventRepository.InMemoryClientEventStore;
        expect({
          response,
          received: (yield* provider.sessions).map((session) => session.received),
          transcript: (yield* Ref.get(transcript.lines)).map((line) => line.entry),
          pushed: (yield* Ref.get(clientEvents.published)).slice(2),
        }).toEqual({
          response: { status: 202, body: { queued: { id } } },
          received: [[KICKOFF]],
          transcript: [
            entry(1, { _tag: "SessionStarted", nativeId: SessionNativeId.make("n1") }),
            entry(2, { _tag: "TutorTextDelta", text: "Hola" }),
            entry(3, { _tag: "MessageQueued", id, text: "Y en no_std?" }),
          ],
          pushed: [
            {
              topic: "dojo",
              event: { _tag: "MessageQueued", dojoId, seq: 3, id, text: "Y en no_std?" },
            },
          ],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given two messages queued during the tutor's turn", () => {
    it.effect("should send both, in order and as one turn, when the turn ends", () =>
      Effect.gen(function* () {
        // Given
        yield* TestClock.setTime(AT.epochMilliseconds);
        yield* connect();
        yield* script(OPEN_TURN);
        const dojoId = yield* createDojo("Rust para firmware");
        yield* publishedOnce(2);
        const a = queuedIdOf(yield* sendMessageController({ dojoId, text: "a" }));
        const b = queuedIdOf(yield* sendMessageController({ dojoId, text: "b" }));
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;

        // When
        yield* provider.emit([{ _tag: "TurnEnded", reason: "completed" }]);
        yield* publishedOnce(8);

        // Then
        const transcript = yield* InMemoryTranscriptRepository.InMemoryTranscriptStore;
        expect({
          received: (yield* provider.sessions).map((session) => session.received),
          transcript: (yield* Ref.get(transcript.lines)).map((line) => line.entry).slice(4),
        }).toEqual({
          received: [[KICKOFF, { text: "a" }, { text: "b" }]],
          transcript: [
            entry(5, { _tag: "TurnChanged", turn: "learner" }),
            entry(6, { _tag: "QueuedMessageSent", id: a }),
            entry(7, { _tag: "QueuedMessageSent", id: b }),
            entry(8, { _tag: "TurnChanged", turn: "tutor" }),
          ],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given the tutor's last turn failed", () => {
    it.effect("should resume the failed session and send the message there", () =>
      Effect.gen(function* () {
        // Given
        yield* TestClock.setTime(AT.epochMilliseconds);
        yield* connect();
        yield* script([
          { _tag: "SessionStarted", nativeId: SessionNativeId.make("n1") },
          {
            _tag: "TurnEnded",
            reason: "failed",
            kind: "crash",
            message: "The CLI stopped.",
            retryAt: Option.none(),
          },
        ]);
        const dojoId = yield* createDojo("Rust para firmware");
        yield* publishedOnce(3);

        // When
        const response = yield* sendMessageController({ dojoId, text: "Para un ESP32" });

        // Then
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
        expect({
          response,
          sessions: (yield* provider.sessions).map(({ spec, received, closed }) => ({
            resume: spec.resume,
            received,
            closed,
          })),
        }).toEqual({
          response: { status: 200, body: { seq: 5 } },
          sessions: [
            { resume: Option.none(), received: [KICKOFF], closed: true },
            { resume: Option.some("n1"), received: [{ text: "Para un ESP32" }], closed: false },
          ],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a message queued during a turn that then failed", () => {
    it.effect("should send it with the learner's next message as one turn", () =>
      Effect.gen(function* () {
        // Given
        yield* TestClock.setTime(AT.epochMilliseconds);
        yield* connect();
        yield* script(OPEN_TURN);
        const dojoId = yield* createDojo("Rust para firmware");
        yield* publishedOnce(2);
        const queued = queuedIdOf(yield* sendMessageController({ dojoId, text: "a" }));
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
        yield* provider.emit([
          {
            _tag: "TurnEnded",
            reason: "failed",
            kind: "crash",
            message: "The CLI stopped.",
            retryAt: Option.none(),
          },
        ]);
        yield* publishedOnce(5);

        // When
        const response = yield* sendMessageController({ dojoId, text: "b" });

        // Then
        const transcript = yield* InMemoryTranscriptRepository.InMemoryTranscriptStore;
        expect({
          response,
          sends: (yield* provider.sessions).map((session) => session.sends),
          transcript: (yield* Ref.get(transcript.lines)).map((line) => line.entry).slice(5),
        }).toEqual({
          response: { status: 200, body: { seq: 8 } },
          sends: [[[KICKOFF]], [[{ text: "a" }, { text: "b" }]]],
          transcript: [
            entry(6, { _tag: "QueuedMessageSent", id: queued }),
            entry(7, { _tag: "LearnerMessage", text: "b" }),
            entry(8, { _tag: "TurnChanged", turn: "tutor" }),
          ],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given an unknown Dojo", () => {
    it.effect("should fail to send", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = "9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d";

        // When
        const response = yield* sendMessageController({ dojoId, text: "x" });

        // Then
        expect(response).toEqual({ status: 404, body: { _tag: "DojoNotFound" } });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a message with nothing in it", () => {
    it.effect("should fail to send", () =>
      Effect.gen(function* () {
        // Given
        yield* connect();
        const dojoId = yield* createDojo("Rust para firmware");

        // When
        const response = yield* sendMessageController({ dojoId, text: "  \n " });

        // Then
        expect(response).toEqual({ status: 400, body: { _tag: "InvalidRequest" } });
      }).pipe(Effect.provide(fakes())),
    );
  });
});

// The tutor's first reply, still being written.
const OPEN_TURN: ReadonlyArray<ProviderEvent> = [
  { _tag: "SessionStarted", nativeId: SessionNativeId.make("n1") },
  { _tag: "TextDelta", text: "Hola" },
];

// The id main gave a queued message, or a stand-in when it queued none.
function queuedIdOf(response: { body: unknown }) {
  return (
    (response.body as Partial<SendMessageQueuedResponseDto>).queued?.id ??
    QueuedMessageId.make("00000000-0000-4000-8000-000000000000")
  );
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

// The supervisor consumes the session on a fiber of its own, so the test lets it run.
const publishedOnce = Effect.fn(function* (count: number) {
  const store = yield* InMemoryClientEventRepository.InMemoryClientEventStore;
  for (let attempt = 0; attempt < 100; attempt++) {
    if ((yield* Ref.get(store.published)).length >= count) break;
    yield* Effect.yieldNow;
  }
  return yield* Ref.get(store.published);
});

function entry(seq: number, event: TranscriptEntry["event"]) {
  return new TranscriptEntry({ seq: Seq.make(seq), at: AT, event });
}
