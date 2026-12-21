import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DojoId, ModelId, SessionId } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Effect, Layer, Logger, Option } from "effect";
import { LiveSession } from "../../../domain/entities/dojo.entity";
import * as DojoMother from "../../../domain/entities/dojo.mother";
import * as LessonProposalMother from "../../../domain/entities/lesson-proposal.mother";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { dojoRepositoryConformance } from "./dojo.repository.conformance";
import { layer } from "./fs-dojo.repository";

dojoRepositoryConformance(Layer.unwrap(Effect.map(temporaryFolder(), (folder) => layerIn(folder))));

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");
const GO = DojoId.make("7a2d4e6f-1b3c-4d5e-8f9a-0b1c2d3e4f5a");

describe("FsDojoRepository", () => {
  describe("given a Dojo with its live session", () => {
    it.effect("should write its dojo.json at version 1 inside its folder", () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* temporaryFolder();
        const dojos = yield* DojoRepository.pipe(Effect.provide(layerIn(folder)));
        const live = new LiveSession({
          id: SessionId.make("5d1b8e2a-9c4f-4a7b-8e3d-2f6a1c0b9d8e"),
          nativeId: Option.none(),
        });

        // When
        yield* dojos.save(DojoMother.create({ id: RUST, liveSession: Option.some(live) }));

        // Then
        expect(yield* readJson(join(folder, "dojos", RUST, ".dojo", "dojo.json"))).toEqual({
          version: 1,
          topic: "Rust para firmware",
          createdAt: "2026-12-20T12:00:00.000Z",
          liveSession: { id: "5d1b8e2a-9c4f-4a7b-8e3d-2f6a1c0b9d8e", nativeId: null },
          proposal: null,
          model: null,
          effort: null,
          archived: false,
          missionSaved: false,
        });
      }),
    );
  });

  describe("given a Dojo with a proposal", () => {
    it.effect("should write the proposal, with null for no warm-up", () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* temporaryFolder();
        const dojos = yield* DojoRepository.pipe(Effect.provide(layerIn(folder)));

        // When
        yield* dojos.save(
          DojoMother.create({ id: RUST, proposal: Option.some(LessonProposalMother.create()) }),
        );

        // Then
        expect(yield* readJson(join(folder, "dojos", RUST, ".dojo", "dojo.json"))).toEqual({
          version: 1,
          topic: "Rust para firmware",
          createdAt: "2026-12-20T12:00:00.000Z",
          liveSession: null,
          proposal: {
            number: 1,
            title: "Ownership",
            objective: "Predict moves",
            duration: 15,
            warmup: null,
          },
          model: null,
          effort: null,
          archived: false,
          missionSaved: false,
        });
      }),
    );
  });

  describe("given a dojo.json written before the mission was tracked", () => {
    it.effect("should read the Dojo as having no mission saved", () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* temporaryFolder();
        yield* writeDojoFile(folder, RUST, {
          version: 1,
          topic: "Rust para firmware",
          createdAt: "2026-12-20T12:00:00.000Z",
          liveSession: null,
          proposal: null,
          model: null,
          effort: null,
          archived: false,
        });
        const dojos = yield* DojoRepository.pipe(Effect.provide(layerIn(folder)));

        // When
        const found = yield* dojos.get(RUST);

        // Then
        expect(found).toEqual(Option.some(DojoMother.create({ id: RUST, missionSaved: false })));
      }),
    );
  });

  describe("given a dojo.json with no archived field", () => {
    it.effect("should read the Dojo as active", () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* temporaryFolder();
        yield* writeDojoFile(folder, RUST, {
          version: 1,
          topic: "Rust para firmware",
          createdAt: "2026-12-20T12:00:00.000Z",
          liveSession: null,
          proposal: null,
          model: null,
          effort: null,
          missionSaved: false,
        });
        const dojos = yield* DojoRepository.pipe(Effect.provide(layerIn(folder)));

        // When
        const found = yield* dojos.get(RUST);

        // Then
        expect(found).toEqual(Option.some(DojoMother.create({ id: RUST, archived: false })));
      }),
    );
  });

  describe("given an archived Dojo", () => {
    it.effect("should write archived as true", () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* temporaryFolder();
        const dojos = yield* DojoRepository.pipe(Effect.provide(layerIn(folder)));

        // When
        yield* dojos.save(DojoMother.create({ id: RUST, archived: true }));

        // Then
        const file = yield* readJson(join(folder, "dojos", RUST, ".dojo", "dojo.json"));
        expect(file).toEqual(expect.objectContaining({ version: 1, archived: true }));
      }),
    );
  });

  describe("given a Dojo with a model and Default effort", () => {
    it.effect("should write the model, and null for the effort", () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* temporaryFolder();
        const dojos = yield* DojoRepository.pipe(Effect.provide(layerIn(folder)));

        // When
        yield* dojos.save(
          DojoMother.create({ id: RUST, model: Option.some(ModelId.make("sonnet")) }),
        );

        // Then
        const file = yield* readJson(join(folder, "dojos", RUST, ".dojo", "dojo.json"));
        expect(file).toEqual(
          expect.objectContaining({ version: 1, model: "sonnet", effort: null }),
        );
      }),
    );
  });

  describe.each([
    {
      name: "is of another version",
      write: (folder: string) =>
        writeDojoFile(folder, GO, {
          version: 2,
          topic: "Rust para firmware",
          createdAt: "2026-12-20T12:00:00.000Z",
          liveSession: null,
          proposal: null,
          model: null,
          effort: null,
          archived: false,
        }),
    },
    {
      name: "is not JSON",
      write: (folder: string) => writeDojoText(folder, GO, '{"version": 1, "topic": "Rust'),
    },
  ])("given a Dojo whose dojo.json $name beside a readable one", ({ write }) => {
    it.effect("should list the readable one and log the one it skipped", () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* temporaryFolder();
        const warnings: Array<{ level: string; message: unknown }> = [];
        const capture = Logger.make(({ logLevel, message }) => {
          warnings.push({
            level: logLevel,
            message: Array.isArray(message) ? message[0] : message,
          });
        });
        const dojos = yield* DojoRepository.pipe(Effect.provide(layerIn(folder)));
        yield* dojos.save(DojoMother.create({ id: RUST }));
        yield* write(folder);

        // When
        const listed = yield* dojos.list.pipe(Effect.provide(Logger.layer([capture])));

        // Then
        expect({ listed, warnings }).toEqual({
          listed: [DojoMother.create({ id: RUST })],
          warnings: [{ level: "Warn", message: `Skipped Dojo ${GO}: its dojo.json can't be read` }],
        });
      }),
    );
  });

  describe("given a file beside the Dojo folders", () => {
    it.effect("should ignore it when listing", () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* temporaryFolder();
        const dojos = yield* DojoRepository.pipe(Effect.provide(layerIn(folder)));
        yield* dojos.save(DojoMother.create({ id: RUST }));
        yield* Effect.promise(() => writeFile(join(folder, "dojos", ".DS_Store"), ""));

        // When
        const listed = yield* dojos.list;

        // Then
        expect(listed).toEqual([DojoMother.create({ id: RUST })]);
      }),
    );
  });

  describe("given a Dojo folder", () => {
    it.effect("should be the folder under the root named by its id", () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* temporaryFolder();
        const dojos = yield* DojoRepository.pipe(Effect.provide(layerIn(folder)));

        // When
        const dojoFolder = dojos.folder(RUST);

        // Then
        expect(dojoFolder).toEqual(join(folder, "dojos", RUST));
      }),
    );
  });
});

function layerIn(folder: string) {
  return layer({ root: join(folder, "dojos") });
}

function writeDojoFile(folder: string, id: string, content: unknown) {
  return writeDojoText(folder, id, JSON.stringify(content));
}

function writeDojoText(folder: string, id: string, text: string) {
  return Effect.promise(async () => {
    await mkdir(join(folder, "dojos", id, ".dojo"), { recursive: true });
    await writeFile(join(folder, "dojos", id, ".dojo", "dojo.json"), text);
  });
}

function readJson(path: string) {
  return Effect.promise(async () => JSON.parse(await readFile(path, "utf8")) as unknown);
}

function temporaryFolder() {
  return Effect.acquireRelease(
    Effect.promise(() => mkdtemp(join(tmpdir(), "dojo-dojos-"))),
    (folder) => Effect.promise(() => rm(folder, { recursive: true, force: true })),
  );
}
