import { DojoId, QueuedMessageId, Seq } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import type * as Layer from "effect/Layer";
import { Transcript } from "../../../domain/entities/transcript.entity";
import { SessionRepository } from "../../../domain/repositories/session.repository";

/** What main holds: each Dojo's transcript. */
export type MainState = { transcripts: ReadonlyMap<DojoId, Transcript> };

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

const ASKED = new Transcript({
  seq: Seq.make(4),
  turn: "learner",
  items: [{ kind: "message", role: "tutor", text: "Hola, ¿para qué?" }],
  queued: [],
});

const WORKING = new Transcript({
  seq: Seq.make(2),
  turn: "tutor",
  items: [{ kind: "message", role: "tutor", text: "Hola" }],
  queued: [],
});

const FAILED = new Transcript({
  seq: Seq.make(4),
  turn: "learner",
  items: [
    { kind: "message", role: "tutor", text: "Hola" },
    { kind: "failure", failure: "connection", retryAt: null },
  ],
  queued: [],
});

const QUEUED_ID = QueuedMessageId.make("5b1e2f3a-4c5d-4e6f-8a7b-9c0d1e2f3a4b");

const QUEUED = new Transcript({
  seq: Seq.make(3),
  turn: "tutor",
  items: [{ kind: "message", role: "tutor", text: "Hola" }],
  queued: [{ id: QUEUED_ID, text: "Y en no_std?", from: "learner", lessonFinished: null }],
});

export const sessionRepositoryConformance = (
  given: (main: MainState) => Layer.Layer<SessionRepository>,
): void => {
  describe("SessionRepository", () => {
    describe("given a Dojo with a transcript", () => {
      it.effect("should read it", () =>
        Effect.gen(function* () {
          // Given
          const sessions = yield* SessionRepository;

          // When
          const transcript = yield* sessions.transcript(RUST);

          // Then
          expect(transcript).toEqual(ASKED);
        }).pipe(Effect.provide(given({ transcripts: new Map([[RUST, ASKED]]) }))),
      );
    });

    describe("given an unknown Dojo", () => {
      it.effect("should fail to read its transcript", () =>
        Effect.gen(function* () {
          // Given
          const sessions = yield* SessionRepository;

          // When
          const error = yield* Effect.flip(sessions.transcript(RUST));

          // Then
          expect(error._tag).toEqual("InfrastructureException");
        }).pipe(Effect.provide(given({ transcripts: new Map() }))),
      );
    });

    describe("given the learner's turn", () => {
      it.effect("should send the message, leaving the tutor working on it", () =>
        Effect.gen(function* () {
          // Given
          const sessions = yield* SessionRepository;

          // When
          const outcome = yield* sessions.send({
            dojoId: RUST,
            message: [{ _tag: "Text", text: "Para un ESP32" }],
          });

          // Then
          expect({ outcome, after: yield* sessions.transcript(RUST) }).toEqual({
            outcome: { _tag: "Sent", seq: 6 },
            after: new Transcript({
              seq: Seq.make(6),
              turn: "tutor",
              items: [
                { kind: "message", role: "tutor", text: "Hola, ¿para qué?" },
                { kind: "message", role: "learner", text: "Para un ESP32" },
              ],
              queued: [],
            }),
          });
        }).pipe(Effect.provide(given({ transcripts: new Map([[RUST, ASKED]]) }))),
      );
    });

    describe("given the tutor's turn", () => {
      it.effect("should queue the message until the turn ends", () =>
        Effect.gen(function* () {
          // Given
          const sessions = yield* SessionRepository;

          // When
          const outcome = yield* sessions.send({
            dojoId: RUST,
            message: [{ _tag: "Text", text: "Y en no_std?" }],
          });

          // Then
          const id = outcome._tag === "Queued" ? outcome.id : QUEUED_ID;
          expect({ outcome, after: yield* sessions.transcript(RUST) }).toEqual({
            outcome: { _tag: "Queued", id },
            after: new Transcript({
              seq: Seq.make(3),
              turn: "tutor",
              items: [{ kind: "message", role: "tutor", text: "Hola" }],
              queued: [{ id, text: "Y en no_std?", from: "learner", lessonFinished: null }],
            }),
          });
        }).pipe(Effect.provide(given({ transcripts: new Map([[RUST, WORKING]]) }))),
      );

      it.effect("should stop the turn", () =>
        Effect.gen(function* () {
          // Given
          const sessions = yield* SessionRepository;

          // When
          const stopped = yield* Effect.exit(sessions.stop(RUST));

          // Then
          expect(stopped).toEqual(Exit.void);
        }).pipe(Effect.provide(given({ transcripts: new Map([[RUST, WORKING]]) }))),
      );
    });

    describe("given a queued message", () => {
      it.effect("should delete it", () =>
        Effect.gen(function* () {
          // Given
          const sessions = yield* SessionRepository;

          // When
          yield* sessions.deleteQueued({ dojoId: RUST, id: QUEUED_ID });

          // Then
          expect(yield* sessions.transcript(RUST)).toEqual(
            new Transcript({
              seq: Seq.make(4),
              turn: "tutor",
              items: [{ kind: "message", role: "tutor", text: "Hola" }],
              queued: [],
            }),
          );
        }).pipe(Effect.provide(given({ transcripts: new Map([[RUST, QUEUED]]) }))),
      );
    });

    describe("given a message no longer queued", () => {
      it.effect("should fail to delete it", () =>
        Effect.gen(function* () {
          // Given
          const sessions = yield* SessionRepository;

          // When
          const error = yield* Effect.flip(sessions.deleteQueued({ dojoId: RUST, id: QUEUED_ID }));

          // Then
          expect(error._tag).toEqual("MessageAlreadySentException");
        }).pipe(Effect.provide(given({ transcripts: new Map([[RUST, WORKING]]) }))),
      );
    });

    describe("given the learner's turn", () => {
      it.effect("should fail to stop the turn", () =>
        Effect.gen(function* () {
          // Given
          const sessions = yield* SessionRepository;

          // When
          const error = yield* Effect.flip(sessions.stop(RUST));

          // Then
          expect(error._tag).toEqual("TutorNotWorkingException");
        }).pipe(Effect.provide(given({ transcripts: new Map([[RUST, ASKED]]) }))),
      );

      it.effect("should fail to retry with no failure to retry", () =>
        Effect.gen(function* () {
          // Given
          const sessions = yield* SessionRepository;

          // When
          const error = yield* Effect.flip(sessions.retry(RUST));

          // Then
          expect(error._tag).toEqual("NothingToRetryException");
        }).pipe(Effect.provide(given({ transcripts: new Map([[RUST, ASKED]]) }))),
      );
    });

    describe("given a turn that failed", () => {
      it.effect("should retry it, giving the tutor the turn", () =>
        Effect.gen(function* () {
          // Given
          const sessions = yield* SessionRepository;

          // When
          yield* sessions.retry(RUST);

          // Then
          expect((yield* sessions.transcript(RUST)).turn).toEqual("tutor");
        }).pipe(Effect.provide(given({ transcripts: new Map([[RUST, FAILED]]) }))),
      );
    });
  });
};
