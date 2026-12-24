import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Effect, Layer } from "effect";
import { DojoRepository } from "@/domain/repositories/dojo.repository";
import * as FsDojoRepository from "@/infrastructure/repositories/dojo/fs-dojo.repository";
import { layer } from "./fs-mission.repository";
import { missionRepositoryConformance } from "./mission.repository.conformance";

missionRepositoryConformance(
  Layer.unwrap(
    Effect.map(temporaryFolder(), (folder) =>
      layer.pipe(Layer.provideMerge(FsDojoRepository.layer({ root: folder }))),
    ),
  ),
  (dojoId, mission) =>
    DojoRepository.use((dojos) =>
      writeText(join(dojos.folder(dojoId), "MISSION.md"), mission.text),
    ),
);

function writeText(path: string, text: string) {
  return Effect.promise(async () => {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, text);
  });
}

function temporaryFolder() {
  return Effect.acquireRelease(
    Effect.promise(() => mkdtemp(join(tmpdir(), "dojo-mission-"))),
    (folder) => Effect.promise(() => rm(folder, { recursive: true, force: true })),
  );
}
