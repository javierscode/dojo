import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { DojoId, LessonNumber } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { LessonFile } from "@/domain/entities/lesson-file.entity";
import { DojoRepository } from "@/domain/repositories/dojo.repository";
import { LessonFileRepository } from "@/domain/repositories/lesson-file.repository";
import * as FsDojoRepository from "@/infrastructure/repositories/dojo/fs-dojo.repository";
import { layer } from "./fs-lesson-file.repository";
import { lessonFileRepositoryConformance } from "./lesson-file.repository.conformance";

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

lessonFileRepositoryConformance(temporaryLayer(), (dojoId, lesson) =>
  DojoRepository.use((dojos) =>
    writeText(join(dojos.folder(dojoId), "lessons", lesson.fileName), lesson.text),
  ),
);

describe("FsLessonFileRepository", () => {
  describe("given files in lessons/ that aren't named NNNN-<slug>.md", () => {
    it.effect("should list only the numbered Markdown files", () =>
      Effect.gen(function* () {
        // Given
        const lessons = yield* LessonFileRepository;
        const folder = (yield* DojoRepository).folder(RUST);
        yield* writeText(join(folder, "lessons", "0003-x.md"), "# X\n");
        yield* writeText(join(folder, "lessons", "0000-zero.md"), "# Zero\n");
        yield* writeText(join(folder, "lessons", "notes.md"), "# Notes\n");
        yield* writeText(join(folder, "lessons", "0004-y.txt"), "Y\n");
        yield* writeText(join(folder, "lessons", "0005-z", "0006-w.md"), "# W\n");

        // When
        const listed = yield* lessons.list(RUST);

        // Then
        expect(listed).toEqual([
          new LessonFile({ number: LessonNumber.make(3), fileName: "0003-x.md", text: "# X\n" }),
        ]);
      }).pipe(Effect.provide(temporaryLayer())),
    );
  });
});

function temporaryLayer() {
  return Layer.unwrap(
    Effect.map(temporaryFolder(), (folder) =>
      layer.pipe(Layer.provideMerge(FsDojoRepository.layer({ root: folder }))),
    ),
  );
}

function writeText(path: string, text: string) {
  return Effect.promise(async () => {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, text);
  });
}

function temporaryFolder() {
  return Effect.acquireRelease(
    Effect.promise(() => mkdtemp(join(tmpdir(), "dojo-lessons-"))),
    (folder) => Effect.promise(() => rm(folder, { recursive: true, force: true })),
  );
}
