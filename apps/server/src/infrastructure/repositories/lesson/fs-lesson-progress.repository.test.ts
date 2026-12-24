import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { DojoId, LessonNumber } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { DateTime, Effect, Layer, Option } from "effect";
import * as LessonProgressMother from "@/domain/entities/lesson-progress.mother";
import { DojoRepository } from "@/domain/repositories/dojo.repository";
import { LessonProgressRepository } from "@/domain/repositories/lesson-progress.repository";
import * as FsDojoRepository from "@/infrastructure/repositories/dojo/fs-dojo.repository";
import { layer } from "./fs-lesson-progress.repository";
import { lessonProgressRepositoryConformance } from "./lesson-progress.repository.conformance";

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

lessonProgressRepositoryConformance(temporaryLayer());

describe("FsLessonProgressRepository", () => {
  describe("given a lesson's first publish", () => {
    it.effect("should write its version 1 file, named as the lesson", () =>
      Effect.gen(function* () {
        // Given
        const progress = yield* LessonProgressRepository;
        const folder = (yield* DojoRepository).folder(RUST);

        // When
        yield* progress.save(RUST, LessonProgressMother.create());

        // Then
        expect(yield* readFiles(join(folder, ".dojo", "lessons"))).toEqual({
          "0001-ownership.json": {
            version: 1,
            sessionId: "5b8f7c1e-2d3a-4b6c-9e8f-1a2b3c4d5e6f",
            published: true,
            finished: false,
            answers: {},
            uiState: {},
            quizHistory: {},
            feedback: null,
            finishedAt: null,
          },
        });
      }).pipe(Effect.provide(temporaryLayer())),
    );
  });

  describe("given a finished lesson", () => {
    it.effect("should write when it finished, as an ISO string", () =>
      Effect.gen(function* () {
        // Given
        const progress = yield* LessonProgressRepository;
        const folder = (yield* DojoRepository).folder(RUST);

        // When
        yield* progress.save(
          RUST,
          LessonProgressMother.create({
            finished: true,
            finishedAt: Option.some(DateTime.makeUnsafe("2026-12-20T10:00:00Z")),
          }),
        );

        // Then
        expect(yield* readFiles(join(folder, ".dojo", "lessons"))).toEqual({
          "0001-ownership.json": {
            ...FILE,
            finished: true,
            finishedAt: "2026-12-20T10:00:00.000Z",
          },
        });
      }).pipe(Effect.provide(temporaryLayer())),
    );
  });

  describe("given a lesson with the tutor's feedback", () => {
    it.effect("should write each verdict by block, and when it was given as an ISO string", () =>
      Effect.gen(function* () {
        // Given
        const progress = yield* LessonProgressRepository;
        const folder = (yield* DojoRepository).folder(RUST);

        // When
        yield* progress.save(
          RUST,
          LessonProgressMother.create({
            finished: true,
            finishedAt: Option.some(DateTime.makeUnsafe("2026-12-20T10:00:00Z")),
            feedback: Option.some({
              items: { w1: { verdict: "partial", comment: "Casi." } },
              givenAt: DateTime.makeUnsafe("2026-12-20T10:30:00Z"),
            }),
          }),
        );

        // Then
        expect(yield* readFiles(join(folder, ".dojo", "lessons"))).toEqual({
          "0001-ownership.json": {
            ...FILE,
            finished: true,
            finishedAt: "2026-12-20T10:00:00.000Z",
            feedback: {
              items: { w1: { verdict: "partial", comment: "Casi." } },
              givenAt: "2026-12-20T10:30:00.000Z",
            },
          },
        });
      }).pipe(Effect.provide(temporaryLayer())),
    );
  });

  describe("given a progress file written before lessons could finish", () => {
    it.effect("should read it as not finished", () =>
      Effect.gen(function* () {
        // Given
        const progress = yield* LessonProgressRepository;
        const lessons = join((yield* DojoRepository).folder(RUST), ".dojo", "lessons");
        yield* writeText(join(lessons, "0001-ownership.json"), JSON.stringify(FILE));

        // When
        const found = yield* progress.get(RUST, LessonNumber.make(1));

        // Then
        expect(found).toEqual(Option.some(LessonProgressMother.create()));
      }).pipe(Effect.provide(temporaryLayer())),
    );
  });

  describe("given a progress file that stored how each quiz ended", () => {
    it.effect("should read only the picks", () =>
      Effect.gen(function* () {
        // Given
        const progress = yield* LessonProgressRepository;
        const lessons = join((yield* DojoRepository).folder(RUST), ".dojo", "lessons");
        yield* writeText(
          join(lessons, "0001-ownership.json"),
          JSON.stringify({ ...FILE, quizHistory: { w1: { picks: [1, 0], outcome: "got-it" } } }),
        );

        // When
        const found = yield* progress.get(RUST, LessonNumber.make(1));

        // Then
        expect(found).toEqual(
          Option.some(LessonProgressMother.create({ quizHistory: { w1: { picks: [1, 0] } } })),
        );
      }).pipe(Effect.provide(temporaryLayer())),
    );
  });

  describe("given a progress file of another version", () => {
    it.effect("should fail to read it", () =>
      Effect.gen(function* () {
        // Given
        const progress = yield* LessonProgressRepository;
        const folder = (yield* DojoRepository).folder(RUST);
        yield* writeText(
          join(folder, ".dojo", "lessons", "0001-ownership.json"),
          JSON.stringify({ ...FILE, version: 2 }),
        );

        // When
        const error = yield* Effect.flip(progress.get(RUST, LessonNumber.make(1)));

        // Then
        expect(error._tag).toEqual("InfrastructureException");
      }).pipe(Effect.provide(temporaryLayer())),
    );
  });

  describe("given files in .dojo/lessons/ that aren't progress", () => {
    it.effect("should list only the numbered JSON files", () =>
      Effect.gen(function* () {
        // Given
        const progress = yield* LessonProgressRepository;
        const lessons = join((yield* DojoRepository).folder(RUST), ".dojo", "lessons");
        yield* writeText(join(lessons, "0001-ownership.json"), JSON.stringify(FILE));
        yield* writeText(join(lessons, "0001-ownership.json.1234.tmp"), "{");
        yield* writeText(join(lessons, "notes.json"), "{}");

        // When
        const listed = yield* progress.list(RUST);

        // Then
        expect(listed).toEqual([LessonProgressMother.create()]);
      }).pipe(Effect.provide(temporaryLayer())),
    );
  });
});

const FILE = {
  version: 1,
  sessionId: "5b8f7c1e-2d3a-4b6c-9e8f-1a2b3c4d5e6f",
  published: true,
  finished: false,
  answers: {},
  uiState: {},
  quizHistory: {},
  feedback: null,
};

function temporaryLayer() {
  return Layer.unwrap(
    Effect.map(temporaryFolder(), (folder) =>
      layer.pipe(Layer.provideMerge(FsDojoRepository.layer({ root: folder }))),
    ),
  );
}

function readFiles(folder: string) {
  return Effect.promise(async () => {
    const names = await readdir(folder);
    const entries = await Promise.all(
      names.map(async (name) => [name, JSON.parse(await readFile(join(folder, name), "utf8"))]),
    );
    return Object.fromEntries(entries);
  });
}

function writeText(path: string, text: string) {
  return Effect.promise(async () => {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, text);
  });
}

function temporaryFolder() {
  return Effect.acquireRelease(
    Effect.promise(() => mkdtemp(join(tmpdir(), "dojo-progress-"))),
    (folder) => Effect.promise(() => rm(folder, { recursive: true, force: true })),
  );
}
