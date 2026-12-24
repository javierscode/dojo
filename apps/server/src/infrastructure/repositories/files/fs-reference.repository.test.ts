import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { DojoId } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Effect, Layer, Option } from "effect";
import { Reference } from "@/domain/entities/reference.entity";
import { DojoRepository } from "@/domain/repositories/dojo.repository";
import { ReferenceRepository } from "@/domain/repositories/reference.repository";
import * as FsDojoRepository from "@/infrastructure/repositories/dojo/fs-dojo.repository";
import { layer } from "./fs-reference.repository";
import { referenceRepositoryConformance } from "./reference.repository.conformance";

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

referenceRepositoryConformance(temporaryLayer(), (dojoId, reference) =>
  DojoRepository.use((dojos) =>
    writeText(join(dojos.folder(dojoId), "reference", `${reference.slug}.md`), reference.text),
  ),
);

describe("FsReferenceRepository", () => {
  describe("given files in reference/ that aren't Markdown, and a folder", () => {
    it.effect("should list only the Markdown files", () =>
      Effect.gen(function* () {
        // Given
        const references = yield* ReferenceRepository;
        const folder = (yield* DojoRepository).folder(RUST);
        yield* writeText(join(folder, "reference", "ownership.md"), "# Ownership\n");
        yield* writeText(join(folder, "reference", "diagram.png"), "png");
        yield* writeText(join(folder, "reference", "drafts", "lifetimes.md"), "# Lifetimes\n");

        // When
        const listed = yield* references.list(RUST);

        // Then
        expect(listed).toEqual([new Reference({ slug: "ownership", text: "# Ownership\n" })]);
      }).pipe(Effect.provide(temporaryLayer())),
    );
  });

  describe("given a slug that climbs out of reference/", () => {
    it.effect("should give none", () =>
      Effect.gen(function* () {
        // Given
        const references = yield* ReferenceRepository;
        const folder = (yield* DojoRepository).folder(RUST);
        yield* writeText(join(folder, "MISSION.md"), "# Mission\n");
        yield* writeText(join(folder, "reference", "drafts", "lifetimes.md"), "# Lifetimes\n");

        // When
        const found = yield* references.get(RUST, "../MISSION");

        // Then
        expect({ found, nested: yield* references.get(RUST, "drafts/lifetimes") }).toEqual({
          found: Option.none(),
          nested: Option.none(),
        });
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
    Effect.promise(() => mkdtemp(join(tmpdir(), "dojo-references-"))),
    (folder) => Effect.promise(() => rm(folder, { recursive: true, force: true })),
  );
}
