import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { type DojoId, LessonNumber } from "@dojo/api-schema";
import { Effect, Layer, Option, Schema } from "effect";
import { LessonFile } from "../../../domain/entities/lesson-file.entity";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { LessonFileRepository } from "../../../domain/repositories/lesson-file.repository";

/**
 * The Markdown files directly in the Dojo's `lessons/` whose names start with a lesson number and
 * a dash. Whether the rest of the file is right is the parser's to say.
 */
export const layer = Layer.effect(
  LessonFileRepository,
  Effect.gen(function* () {
    const dojos = yield* DojoRepository;
    const list = (dojoId: DojoId) =>
      Effect.tryPromise({
        try: () => readLessons(join(dojos.folder(dojoId), "lessons")),
        catch: (cause) => new InfrastructureException({ cause }),
      });
    return LessonFileRepository.of({
      list,
      get: (dojoId, fileName) =>
        Effect.map(list(dojoId), (lessons) =>
          Option.fromUndefinedOr(lessons.find((lesson) => lesson.fileName === fileName)),
        ),
    });
  }),
);

const isLessonNumber = Schema.is(LessonNumber);

async function readLessons(folder: string): Promise<ReadonlyArray<LessonFile>> {
  const entries = await readdir(folder, { withFileTypes: true }).catch((error: unknown) => {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  });
  const lessons = await Promise.all(
    entries.flatMap((entry) => {
      const number = Number(/^(\d+)-.+\.md$/.exec(entry.name)?.[1]);
      if (!entry.isFile() || !isLessonNumber(number)) return [];
      return [
        readFile(join(folder, entry.name), "utf8").then(
          (text) => new LessonFile({ number, fileName: entry.name, text }),
        ),
      ];
    }),
  );
  return lessons.sort((a, b) => a.number - b.number || compare(a.fileName, b.fileName));
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
