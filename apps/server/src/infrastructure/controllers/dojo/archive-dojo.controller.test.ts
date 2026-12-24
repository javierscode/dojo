import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { type DojoDto, DojoId, Seq } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { DateTime, Effect, Layer, Option, Ref } from "effect";
import { TestClock } from "effect/testing";
import * as SessionSupervisor from "@/application/supervisors/session/session.supervisor";
import { Connection } from "@/domain/entities/connection.entity";
import * as DojoMother from "@/domain/entities/dojo.mother";
import { TranscriptEntry } from "@/domain/entities/transcript-entry.entity";
import { DojoRepository } from "@/domain/repositories/dojo.repository";
import type { ProviderEvent } from "@/domain/repositories/provider.repository";
import { SessionNativeId } from "@/domain/value-objects/session-native-id.vo";
import * as InMemoryClientEventRepository from "@/infrastructure/repositories/client-event/in-memory-client-event.repository";
import * as InMemoryConnectionRepository from "@/infrastructure/repositories/connection/in-memory-connection.repository";
import * as FsDojoRepository from "@/infrastructure/repositories/dojo/fs-dojo.repository";
import * as InMemoryDojoRepository from "@/infrastructure/repositories/dojo/in-memory-dojo.repository";
import * as InMemoryLearningRecordRepository from "@/infrastructure/repositories/files/in-memory-learning-record.repository";
import * as InMemoryMissionRepository from "@/infrastructure/repositories/files/in-memory-mission.repository";
import * as InMemoryLessonProgressRepository from "@/infrastructure/repositories/lesson/in-memory-lesson-progress.repository";
import * as InMemoryMcpServerRepository from "@/infrastructure/repositories/mcp-server/in-memory-mcp-server.repository";
import * as InMemoryProviderRepository from "@/infrastructure/repositories/provider/in-memory-provider.repository";
import * as InMemoryTranscriptRepository from "@/infrastructure/repositories/transcript/in-memory-transcript.repository";
import { getTranscriptController } from "@/infrastructure/controllers/session/get-transcript.controller";
import { archiveDojoController } from "./archive-dojo.controller";
import { createDojoController } from "./create-dojo.controller";
import { listDojosController } from "./list-dojos.controller";

describe("archiveDojoController", () => {
  describe("given a valid request while the Dojo's tutor works", () => {
    it.effect("should archive it, stopping the turn and closing its session", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* workingDojo();

        // When
        const response = yield* archiveDojoController({ dojoId });

        // Then
        const dojos = yield* InMemoryDojoRepository.InMemoryDojoStore;
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
        expect({
          response,
          archived: (yield* Ref.get(dojos.dojos)).map((dojo) => dojo.archived),
          closed: (yield* provider.sessions).map((session) => session.closed),
          transcript: yield* transcript(),
          listed: (yield* listDojosController({})).body,
        }).toEqual({
          response: { status: 200, body: {} },
          archived: [true],
          closed: [true],
          transcript: [
            entry(1, { _tag: "SessionStarted", nativeId: SessionNativeId.make("n1") }),
            entry(2, { _tag: "TutorTextDelta", text: "Hola" }),
            entry(3, { _tag: "TurnChanged", turn: "learner" }),
          ],
          listed: [
            {
              id: dojoId,
              name: "Rust para firmware",
              phase: "planning",
              turn: "learner",
              model: null,
              effort: null,
              missionSaved: false,
              archived: true,
            },
          ],
        });
      }).pipe(Effect.provide(fakes(InMemoryDojoRepository.layer))),
    );
  });

  describe("given a tool still running when the Dojo is archived", () => {
    it.effect("should show that tool failed in the conversation", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* workingDojo([...OPEN_TURN, SEARCHING], 3);

        // When
        yield* archiveDojoController({ dojoId });

        // Then
        const response = yield* getTranscriptController({ dojoId });
        expect((response.body as { items: ReadonlyArray<unknown> }).items).toEqual([
          { kind: "message", role: "tutor", text: "Hola" },
          {
            kind: "activity",
            id: "t1",
            label: "Searched the web for esp32 rust",
            status: "failed",
          },
        ]);
      }).pipe(Effect.provide(fakes(InMemoryDojoRepository.layer))),
    );
  });

  describe("given a Dojo with no session open since the app launched", () => {
    it.effect("should archive it, opening no session", () =>
      Effect.gen(function* () {
        // Given
        const dojos = yield* InMemoryDojoRepository.InMemoryDojoStore;
        yield* Ref.set(dojos.dojos, [DojoMother.create({ id: RUST })]);

        // When
        const response = yield* archiveDojoController({ dojoId: RUST });

        // Then
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
        expect({
          response,
          stored: yield* Ref.get(dojos.dojos),
          sessions: yield* provider.sessions,
        }).toEqual({
          response: { status: 200, body: {} },
          stored: [DojoMother.create({ id: RUST, archived: true })],
          sessions: [],
        });
      }).pipe(Effect.provide(fakes(InMemoryDojoRepository.layer))),
    );
  });

  describe("given a Dojo folder with the tutor's files in it", () => {
    it.effect("should keep every file as it was, but dojo.json", () =>
      Effect.gen(function* () {
        // Given
        const dojos = yield* DojoRepository;
        yield* dojos.save(DojoMother.create({ id: RUST }));
        const folder = dojos.folder(RUST);
        yield* writeFiles(folder, {
          "mission.md": "# Rust para firmware en ESP32\n",
          "resources.md": "# Resources\n",
          "lessons/01-ownership.md": "---\ntitle: Ownership\n---\n",
          "learning-records/001.md": "# Ownership\n",
          ".dojo/sessions/5d1b8e2a-9c4f-4a7b-8e3d-2f6a1c0b9d8e.jsonl": "{}\n",
        });
        const before = yield* filesIn(folder);

        // When
        const response = yield* archiveDojoController({ dojoId: RUST });

        // Then
        const { [DOJO_JSON]: dojoJson, ...rest } = yield* filesIn(folder);
        const { [DOJO_JSON]: _, ...restBefore } = before;
        expect({
          response,
          rest,
          archived: (JSON.parse(dojoJson ?? "{}") as { archived?: boolean }).archived,
        }).toEqual({
          response: { status: 200, body: {} },
          rest: restBefore,
          archived: true,
        });
      }).pipe(
        Effect.provide(
          Layer.unwrap(
            Effect.map(temporaryFolder(), (root) => fakes(FsDojoRepository.layer({ root }))),
          ),
        ),
      ),
    );
  });

  describe("given an unknown Dojo", () => {
    it.effect("should fail to archive it", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = BREAD;

        // When
        const response = yield* archiveDojoController({ dojoId });

        // Then
        expect(response).toEqual({ status: 404, body: { _tag: "DojoNotFound" } });
      }).pipe(Effect.provide(fakes(InMemoryDojoRepository.layer))),
    );
  });

  describe("given a Dojo id that is not one", () => {
    it.effect("should fail to archive", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = "../rust";

        // When
        const response = yield* archiveDojoController({ dojoId });

        // Then
        expect(response).toEqual({ status: 400, body: { _tag: "InvalidRequest" } });
      }).pipe(Effect.provide(fakes(InMemoryDojoRepository.layer))),
    );
  });
});

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");
const BREAD = DojoId.make("9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d");
const AT = DateTime.makeUnsafe("2026-12-20T12:00:00Z");
const DOJO_JSON = ".dojo/dojo.json";

// The tutor's first reply, still being written.
const OPEN_TURN: ReadonlyArray<ProviderEvent> = [
  { _tag: "SessionStarted", nativeId: SessionNativeId.make("n1") },
  { _tag: "TextDelta", text: "Hola" },
];

function fakes<ROut>(dojos: Layer.Layer<ROut>) {
  return SessionSupervisor.layer.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        dojos,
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

const SEARCHING: ProviderEvent = {
  _tag: "ToolActivity",
  toolUseId: "t1",
  tool: "WebSearch",
  input: { query: "esp32 rust" },
  status: "running",
};

// A Dojo whose tutor is still writing its first reply, having played `events`, which push
// `published` client events.
const workingDojo = Effect.fn(function* (
  events: ReadonlyArray<ProviderEvent> = OPEN_TURN,
  published = 2,
) {
  yield* TestClock.setTime(AT.epochMilliseconds);
  const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore;
  yield* Ref.set(
    connections.connection,
    new Connection({ inUse: Option.some("claude-code"), apiKey: Option.none() }),
  );
  const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
  yield* provider.script(events);
  const response = yield* createDojoController({ topic: "Rust para firmware" });
  yield* InMemoryClientEventRepository.awaitPublished(published);
  return DojoId.make((response.body as DojoDto).id);
});

const transcript = Effect.fn(function* () {
  const store = yield* InMemoryTranscriptRepository.InMemoryTranscriptStore;
  return (yield* Ref.get(store.lines)).map((line) => line.entry);
});

function entry(seq: number, event: TranscriptEntry["event"]) {
  return new TranscriptEntry({ seq: Seq.make(seq), at: AT, event });
}

function temporaryFolder() {
  return Effect.acquireRelease(
    Effect.promise(() => mkdtemp(join(tmpdir(), "dojo-archive-"))),
    (folder) => Effect.promise(() => rm(folder, { recursive: true, force: true })),
  );
}

function writeFiles(folder: string, files: Record<string, string>) {
  return Effect.promise(async () => {
    for (const [path, content] of Object.entries(files)) {
      await mkdir(dirname(join(folder, path)), { recursive: true });
      await writeFile(join(folder, path), content, "utf8");
    }
  });
}

// Every file under the folder, by its path in it, with its contents.
function filesIn(folder: string) {
  return Effect.promise(async () => {
    const entries = await readdir(folder, { recursive: true, withFileTypes: true });
    const files = await Promise.all(
      entries
        .filter((entry) => entry.isFile())
        .map(async (entry) => {
          const path = join(entry.parentPath, entry.name);
          return [relative(folder, path), await readFile(path, "utf8")] as const;
        }),
    );
    return Object.fromEntries(files) as Record<string, string>;
  });
}
