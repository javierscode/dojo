import { DojoId, Seq } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Effect, type Layer } from "effect";
import * as TranscriptEntryMother from "../../../domain/entities/transcript-entry.mother";
import { TranscriptRepository } from "../../../domain/repositories/transcript.repository";
import { SessionId } from "../../../domain/value-objects/session-id.vo";
import { SessionNativeId } from "../../../domain/value-objects/session-native-id.vo";

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");
const FIRST = SessionId.make("5d1b8e2a-9c4f-4a7b-8e3d-2f6a1c0b9d8e");
const SECOND = SessionId.make("7e2c9f3b-0d5a-4b8c-9f4e-3a7b2d1c0e9f");

export const transcriptRepositoryConformance = (
  layer: Layer.Layer<TranscriptRepository, unknown>,
): void => {
  describe("TranscriptRepository", () => {
    describe("given nothing was appended", () => {
      it.effect("should read an empty transcript", () =>
        Effect.gen(function* () {
          // Given
          const transcripts = yield* TranscriptRepository;

          // When
          const entries = yield* transcripts.read(RUST, FIRST);

          // Then
          expect(entries).toEqual([]);
        }).pipe(Effect.provide(layer)),
      );
    });

    describe("given entries appended to a session", () => {
      it.effect("should read them back in the order appended", () =>
        Effect.gen(function* () {
          // Given
          const transcripts = yield* TranscriptRepository;
          yield* transcripts.append(RUST, FIRST, started);
          yield* transcripts.append(RUST, FIRST, delta);
          yield* transcripts.append(RUST, FIRST, turnChanged);

          // When
          const entries = yield* transcripts.read(RUST, FIRST);

          // Then
          expect(entries).toEqual([started, delta, turnChanged]);
        }).pipe(Effect.provide(layer)),
      );
    });

    describe("given entries appended to two sessions", () => {
      it.effect("should read each session's own", () =>
        Effect.gen(function* () {
          // Given
          const transcripts = yield* TranscriptRepository;
          yield* transcripts.append(RUST, FIRST, started);
          yield* transcripts.append(RUST, SECOND, delta);

          // When
          const entries = [
            yield* transcripts.read(RUST, FIRST),
            yield* transcripts.read(RUST, SECOND),
          ];

          // Then
          expect(entries).toEqual([[started], [delta]]);
        }).pipe(Effect.provide(layer)),
      );
    });
  });
};

const started = TranscriptEntryMother.create({
  seq: Seq.make(1),
  event: { _tag: "SessionStarted", nativeId: SessionNativeId.make("n1") },
});
const delta = TranscriptEntryMother.create({
  seq: Seq.make(2),
  event: { _tag: "TutorTextDelta", text: "Hola, ¿para qué?" },
});
const turnChanged = TranscriptEntryMother.create({
  seq: Seq.make(3),
  event: { _tag: "TurnChanged", turn: "learner" },
});
