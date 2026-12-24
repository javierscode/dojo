import { DojoId, Seq } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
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
});

const WORKING = new Transcript({
  seq: Seq.make(2),
  turn: "tutor",
  items: [{ kind: "message", role: "tutor", text: "Hola" }],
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
          const seq = yield* sessions.send({
            dojoId: RUST,
            message: [{ _tag: "Text", text: "Para un ESP32" }],
          });

          // Then
          expect({ seq, after: yield* sessions.transcript(RUST) }).toEqual({
            seq: 6,
            after: new Transcript({
              seq: Seq.make(6),
              turn: "tutor",
              items: [
                { kind: "message", role: "tutor", text: "Hola, ¿para qué?" },
                { kind: "message", role: "learner", text: "Para un ESP32" },
              ],
            }),
          });
        }).pipe(Effect.provide(given({ transcripts: new Map([[RUST, ASKED]]) }))),
      );
    });

    describe("given the tutor's turn", () => {
      it.effect("should fail to send", () =>
        Effect.gen(function* () {
          // Given
          const sessions = yield* SessionRepository;

          // When
          const error = yield* Effect.flip(
            sessions.send({ dojoId: RUST, message: [{ _tag: "Text", text: "Para un ESP32" }] }),
          );

          // Then
          expect({ error: error._tag, after: yield* sessions.transcript(RUST) }).toEqual({
            error: "InfrastructureException",
            after: WORKING,
          });
        }).pipe(Effect.provide(given({ transcripts: new Map([[RUST, WORKING]]) }))),
      );
    });
  });
};
