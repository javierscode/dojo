import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { DojoId } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { LearningRecord } from "@/domain/entities/learning-record.entity";
import { DojoRepository } from "@/domain/repositories/dojo.repository";
import { LearningRecordRepository } from "@/domain/repositories/learning-record.repository";
import * as FsDojoRepository from "@/infrastructure/repositories/dojo/fs-dojo.repository";
import { layer } from "./fs-learning-record.repository";
import { learningRecordRepositoryConformance } from "./learning-record.repository.conformance";

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

learningRecordRepositoryConformance(temporaryLayer(), (dojoId, record) =>
  DojoRepository.use((dojos) =>
    writeText(join(dojos.folder(dojoId), "learning-records", record.fileName), record.text),
  ),
);

describe("FsLearningRecordRepository", () => {
  describe("given files in learning-records/ whose names don't start with a number", () => {
    it.effect("should list only the numbered Markdown files", () =>
      Effect.gen(function* () {
        // Given
        const records = yield* LearningRecordRepository;
        const folder = (yield* DojoRepository).folder(RUST);
        yield* writeText(join(folder, "learning-records", "0003-x.md"), "# X\n");
        yield* writeText(join(folder, "learning-records", "notes.md"), "# Notes\n");
        yield* writeText(join(folder, "learning-records", "0004-y.txt"), "Y\n");
        yield* writeText(join(folder, "learning-records", "0005-z", "0006-w.md"), "# W\n");

        // When
        const listed = yield* records.list(RUST);

        // Then
        expect(listed).toEqual([
          new LearningRecord({ number: 3, fileName: "0003-x.md", text: "# X\n" }),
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
    Effect.promise(() => mkdtemp(join(tmpdir(), "dojo-records-"))),
    (folder) => Effect.promise(() => rm(folder, { recursive: true, force: true })),
  );
}
