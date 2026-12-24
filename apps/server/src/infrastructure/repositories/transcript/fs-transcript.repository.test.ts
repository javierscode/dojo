import { appendFile, mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DojoId, QueuedMessageId, Seq } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import * as TranscriptEntryMother from "../../../domain/entities/transcript-entry.mother";
import { TranscriptRepository } from "../../../domain/repositories/transcript.repository";
import { SessionId } from "../../../domain/value-objects/session-id.vo";
import { SessionNativeId } from "../../../domain/value-objects/session-native-id.vo";
import * as FsDojoRepository from "../dojo/fs-dojo.repository";
import { layer } from "./fs-transcript.repository";
import { transcriptRepositoryConformance } from "./transcript.repository.conformance";

transcriptRepositoryConformance(Layer.unwrap(Effect.map(temporaryFolder(), transcriptsIn)));

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");
const SESSION = SessionId.make("5d1b8e2a-9c4f-4a7b-8e3d-2f6a1c0b9d8e");
const QUEUED = QueuedMessageId.make("1f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

describe("FsTranscriptRepository", () => {
  describe("given entries appended", () => {
    it.effect("should write one JSON line per entry in the session's file", () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* temporaryFolder();
        const transcripts = yield* TranscriptRepository.pipe(Effect.provide(transcriptsIn(folder)));

        // When
        yield* transcripts.append(
          RUST,
          SESSION,
          TranscriptEntryMother.create({
            seq: Seq.make(1),
            event: { _tag: "SessionStarted", nativeId: SessionNativeId.make("n1") },
          }),
        );
        yield* transcripts.append(
          RUST,
          SESSION,
          TranscriptEntryMother.create({
            seq: Seq.make(2),
            event: { _tag: "TurnChanged", turn: "learner" },
          }),
        );

        // Then
        const text = yield* Effect.promise(() =>
          readFile(join(folder, RUST, ".dojo", "sessions", `${SESSION}.jsonl`), "utf8"),
        );
        expect(text.split("\n").map((line) => (line === "" ? line : JSON.parse(line)))).toEqual([
          {
            seq: 1,
            at: "2026-12-20T12:00:00.000Z",
            event: { _tag: "SessionStarted", nativeId: "n1" },
          },
          {
            seq: 2,
            at: "2026-12-20T12:00:00.000Z",
            event: { _tag: "TurnChanged", turn: "learner" },
          },
          "",
        ]);
      }),
    );

    it.effect("should read them back from a new adapter on the same folder", () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* temporaryFolder();
        const entry = TranscriptEntryMother.create({ seq: Seq.make(1) });
        yield* TranscriptRepository.use((transcripts) =>
          transcripts.append(RUST, SESSION, entry),
        ).pipe(Effect.provide(transcriptsIn(folder)));

        // When
        const entries = yield* TranscriptRepository.use((transcripts) =>
          transcripts.read(RUST, SESSION),
        ).pipe(Effect.provide(transcriptsIn(folder)));

        // Then
        expect(entries).toEqual([entry]);
      }),
    );
  });

  describe("given a queued message written before the app sent messages of its own", () => {
    it.effect("should read it as the learner's", () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* temporaryFolder();
        const transcripts = yield* TranscriptRepository.pipe(Effect.provide(transcriptsIn(folder)));
        yield* transcripts.append(
          RUST,
          SESSION,
          TranscriptEntryMother.create({ seq: Seq.make(1) }),
        );
        yield* Effect.promise(() =>
          appendFile(
            join(folder, RUST, ".dojo", "sessions", `${SESSION}.jsonl`),
            `${JSON.stringify({
              seq: 2,
              at: "2026-12-20T12:00:00.000Z",
              event: { _tag: "MessageQueued", id: QUEUED, text: "Y en no_std?" },
            })}\n`,
          ),
        );

        // When
        const entries = yield* transcripts.read(RUST, SESSION);

        // Then
        expect(entries.map((entry) => entry.event)).toEqual([
          { _tag: "TutorTextDelta", text: "Hola" },
          { _tag: "MessageQueued", id: QUEUED, text: "Y en no_std?", from: "learner" },
        ]);
      }),
    );
  });

  describe("given a quit cut the last line short", () => {
    it.effect("should ignore the cut line", () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* temporaryFolder();
        const transcripts = yield* TranscriptRepository.pipe(Effect.provide(transcriptsIn(folder)));
        const entry = TranscriptEntryMother.create({ seq: Seq.make(1) });
        yield* transcripts.append(RUST, SESSION, entry);
        yield* Effect.promise(() =>
          appendFile(
            join(folder, RUST, ".dojo", "sessions", `${SESSION}.jsonl`),
            '{"seq":2,"at":"2026-12-',
          ),
        );

        // When
        const entries = yield* transcripts.read(RUST, SESSION);

        // Then
        expect(entries).toEqual([entry]);
      }),
    );

    it.effect("should append the next entry after the last complete line", () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* temporaryFolder();
        const transcripts = yield* TranscriptRepository.pipe(Effect.provide(transcriptsIn(folder)));
        const first = TranscriptEntryMother.create({ seq: Seq.make(1) });
        const next = TranscriptEntryMother.create({ seq: Seq.make(2) });
        yield* transcripts.append(RUST, SESSION, first);
        yield* Effect.promise(() =>
          appendFile(
            join(folder, RUST, ".dojo", "sessions", `${SESSION}.jsonl`),
            '{"seq":2,"at":"2026-12-',
          ),
        );

        // When
        yield* transcripts.append(RUST, SESSION, next);

        // Then
        expect(yield* transcripts.read(RUST, SESSION)).toEqual([first, next]);
      }),
    );
  });

  describe("given a quit cut the only line short", () => {
    it.effect("should append the next entry as the first line", () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* temporaryFolder();
        const transcripts = yield* TranscriptRepository.pipe(Effect.provide(transcriptsIn(folder)));
        const entry = TranscriptEntryMother.create({ seq: Seq.make(1) });
        yield* Effect.promise(async () => {
          await mkdir(join(folder, RUST, ".dojo", "sessions"), { recursive: true });
          await appendFile(
            join(folder, RUST, ".dojo", "sessions", `${SESSION}.jsonl`),
            '{"seq":1,"at":"2026-12-',
          );
        });

        // When
        yield* transcripts.append(RUST, SESSION, entry);

        // Then
        expect(yield* transcripts.read(RUST, SESSION)).toEqual([entry]);
      }),
    );
  });
});

function transcriptsIn(folder: string) {
  return layer.pipe(Layer.provide(FsDojoRepository.layer({ root: folder })));
}

function temporaryFolder() {
  return Effect.acquireRelease(
    Effect.promise(() => mkdtemp(join(tmpdir(), "dojo-transcripts-"))),
    (folder) => Effect.promise(() => rm(folder, { recursive: true, force: true })),
  );
}
