import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DojoId } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Effect, Layer, Option } from "effect";
import { LiveSession } from "../../../domain/entities/dojo.entity";
import * as DojoMother from "../../../domain/entities/dojo.mother";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { SessionId } from "../../../domain/value-objects/session-id.vo";
import { dojoRepositoryConformance } from "./dojo.repository.conformance";
import { layer } from "./fs-dojo.repository";

dojoRepositoryConformance(Layer.unwrap(Effect.map(temporaryFolder(), (folder) => layerIn(folder))));

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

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
        });
      }),
    );
  });

  describe("given a folder whose dojo.json is of another version", () => {
    it.effect("should fail to list the Dojos", () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* temporaryFolder();
        yield* writeDojoFile(folder, RUST, {
          version: 2,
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
        const error = yield* Effect.flip(dojos.list);

        // Then
        expect(error._tag).toEqual("InfrastructureException");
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
  return Effect.promise(async () => {
    await mkdir(join(folder, "dojos", id, ".dojo"), { recursive: true });
    await writeFile(join(folder, "dojos", id, ".dojo", "dojo.json"), JSON.stringify(content));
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
