import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { type DojoId, LessonNumber } from "@dojo/api-schema";
import { Effect, Layer, Option, Schema, Semaphore } from "effect";
import {
  Feedback,
  FreeformAnswer,
  LessonProgress,
  QuizAttempts,
} from "../../../domain/entities/lesson-progress.entity";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { LessonProgressRepository } from "../../../domain/repositories/lesson-progress.repository";
import { SessionId } from "../../../domain/value-objects/session-id.vo";

/** Each lesson's progress in `.dojo/lessons/`, named as its lesson file, as JSON. */
export const layer = Layer.effect(
  LessonProgressRepository,
  Effect.gen(function* () {
    const dojos = yield* DojoRepository;
    const folderOf = (dojoId: DojoId) => join(dojos.folder(dojoId), ".dojo", "lessons");
    // An answer saved between an update's read and its write would be lost, so every write to
    // one Dojo's progress waits for the one before.
    const locks = new Map<DojoId, Semaphore.Semaphore>();
    const lockOf = (dojoId: DojoId) => {
      const existing = locks.get(dojoId);
      if (existing !== undefined) return existing;
      const lock = Semaphore.makeUnsafe(1);
      locks.set(dojoId, lock);
      return lock;
    };
    const list = (dojoId: DojoId) =>
      Effect.tryPromise({
        try: () => readProgress(folderOf(dojoId)),
        catch: (cause) => new InfrastructureException({ cause }),
      });
    const get = (dojoId: DojoId, number: LessonNumber) =>
      Effect.map(list(dojoId), (all) =>
        Option.fromUndefinedOr(all.find((progress) => progress.number === number)),
      );
    const write = (dojoId: DojoId, progress: LessonProgress) =>
      Effect.tryPromise({
        try: () => writeProgress(folderOf(dojoId), progress),
        catch: (cause) => new InfrastructureException({ cause }),
      });
    return LessonProgressRepository.of({
      list,
      get,
      update: (dojoId, number, f) =>
        get(dojoId, number).pipe(
          Effect.flatMap(
            Option.match({
              onNone: () => Effect.succeedNone,
              onSome: (stored) =>
                Effect.flatMap(f(stored), ({ progress, result }) =>
                  Effect.as(write(dojoId, progress), Option.some(result)),
                ),
            }),
          ),
          Semaphore.withPermit(lockOf(dojoId)),
        ),
      save: (dojoId, progress) =>
        write(dojoId, progress).pipe(Semaphore.withPermit(lockOf(dojoId))),
    });
  }),
);

// Any other version is a file this version can't read.
const ProgressFile = Schema.fromJsonString(
  Schema.Struct({
    version: Schema.Literal(1),
    sessionId: SessionId,
    published: Schema.Boolean,
    finished: Schema.Boolean,
    answers: Schema.Record(Schema.String, FreeformAnswer),
    uiState: Schema.Record(Schema.String, Schema.Unknown),
    quizHistory: Schema.Record(Schema.String, QuizAttempts),
    feedback: Schema.NullOr(
      Schema.Struct({ items: Feedback.fields.items, givenAt: Schema.DateTimeUtcFromString }),
    ),
    // Files written before lessons could finish leave it out.
    finishedAt: Schema.optionalKey(Schema.NullOr(Schema.DateTimeUtcFromString)),
  }),
  { space: 2 },
);

const decodeFile = Schema.decodeUnknownPromise(ProgressFile);
const encodeFile = Schema.encodePromise(ProgressFile);
const isLessonNumber = Schema.is(LessonNumber);

const FILE_NAME = /^(\d+)-(.+)\.json$/;

async function readProgress(folder: string): Promise<ReadonlyArray<LessonProgress>> {
  const names = await readdir(folder).catch((error: unknown) => {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  });
  const all = await Promise.all(
    names.flatMap((name) => {
      const [, digits, slug] = FILE_NAME.exec(name) ?? [];
      const number = Number(digits);
      if (slug === undefined || !isLessonNumber(number)) return [];
      return [
        readFile(join(folder, name), "utf8")
          .then(decodeFile)
          .then(
            (file) =>
              new LessonProgress({
                number,
                slug,
                sessionId: file.sessionId,
                published: file.published,
                finished: file.finished,
                finishedAt: Option.fromNullishOr(file.finishedAt),
                answers: file.answers,
                uiState: file.uiState,
                quizHistory: file.quizHistory,
                feedback: Option.fromNullOr(file.feedback),
              }),
          ),
      ];
    }),
  );
  return all.sort((a, b) => a.number - b.number);
}

// A lesson renamed between publishes leaves its old progress file behind, which goes.
async function writeProgress(folder: string, progress: LessonProgress): Promise<void> {
  const text = await encodeFile({
    version: 1,
    sessionId: progress.sessionId,
    published: progress.published,
    finished: progress.finished,
    answers: progress.answers,
    uiState: progress.uiState,
    quizHistory: progress.quizHistory,
    feedback: Option.getOrNull(progress.feedback),
    finishedAt: Option.getOrNull(progress.finishedAt),
  });
  const name = `${String(progress.number).padStart(4, "0")}-${progress.slug}.json`;
  await writeAtomically(join(folder, name), text);
  const stale = (await readdir(folder)).filter(
    (other) => other !== name && Number(FILE_NAME.exec(other)?.[1]) === progress.number,
  );
  await Promise.all(stale.map((other) => rm(join(folder, other), { force: true })));
}

// A quit mid-write leaves the temporary file behind, never a half-written progress file.
async function writeAtomically(path: string, text: string): Promise<void> {
  const temporary = `${path}.${randomUUID()}.tmp`;
  await mkdir(dirname(path), { recursive: true });
  try {
    await writeFile(temporary, text, "utf8");
    await rename(temporary, path);
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
}
