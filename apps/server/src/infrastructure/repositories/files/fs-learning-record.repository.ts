import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { DojoId } from "@dojo/api-schema";
import { Effect, Layer, Option } from "effect";
import { LearningRecord } from "../../../domain/entities/learning-record.entity";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { LearningRecordRepository } from "../../../domain/repositories/learning-record.repository";

/**
 * The Markdown files directly in the Dojo's `learning-records/` whose names start with a number and
 * a dash. Whether the rest of the name is right is the contract's to say.
 */
export const layer = Layer.effect(
  LearningRecordRepository,
  Effect.gen(function* () {
    const dojos = yield* DojoRepository;
    const list = (dojoId: DojoId) =>
      Effect.tryPromise({
        try: () => readRecords(join(dojos.folder(dojoId), "learning-records")),
        catch: (cause) => new InfrastructureException({ cause }),
      });
    return LearningRecordRepository.of({
      list,
      get: (dojoId, number) =>
        Effect.map(list(dojoId), (records) =>
          Option.fromUndefinedOr(records.find((record) => record.number === number)),
        ),
    });
  }),
);

async function readRecords(folder: string): Promise<ReadonlyArray<LearningRecord>> {
  const entries = await readdir(folder, { withFileTypes: true }).catch((error: unknown) => {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  });
  const records = await Promise.all(
    entries.flatMap((entry) => {
      const number = /^(\d+)-.+\.md$/.exec(entry.name)?.[1];
      if (!entry.isFile() || number === undefined) return [];
      return [
        readFile(join(folder, entry.name), "utf8").then(
          (text) => new LearningRecord({ number: Number(number), fileName: entry.name, text }),
        ),
      ];
    }),
  );
  return records.sort((a, b) => a.number - b.number || compare(a.fileName, b.fileName));
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
