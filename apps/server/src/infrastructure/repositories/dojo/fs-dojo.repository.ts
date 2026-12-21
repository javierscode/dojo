import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { DojoId, DojoTopic, Effort, LessonNumber, ModelId, SessionId } from "@dojo/api-schema";
import { Effect, Layer, Option, Schema, Semaphore } from "effect";
import { Dojo, LiveSession } from "../../../domain/entities/dojo.entity";
import { LessonProposal } from "../../../domain/entities/lesson-proposal.entity";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { SessionNativeId } from "../../../domain/value-objects/session-native-id.vo";

/** Each Dojo is a folder under `root`, named by its id, with its state in `.dojo/dojo.json`. */
export const layer = (options: { root: string }) =>
  Layer.sync(DojoRepository, () => {
    const folder = (id: DojoId) => join(options.root, id);
    // A write between an update's read and its own would be lost, so every write to one Dojo's
    // dojo.json waits for the one before.
    const locks = new Map<DojoId, Semaphore.Semaphore>();
    const lockOf = (id: DojoId) => {
      const existing = locks.get(id);
      if (existing !== undefined) return existing;
      const lock = Semaphore.makeUnsafe(1);
      locks.set(id, lock);
      return lock;
    };
    const get = (id: DojoId) =>
      readIfPresent(dojoFile(folder(id))).pipe(
        Effect.flatMap(
          Option.match({
            onNone: () => Effect.succeedNone,
            onSome: (text) =>
              Effect.map(decodeDojoFile(text), (file) => Option.some(toDojo(id, file))),
          }),
        ),
        Effect.mapError(toInfrastructureException),
      );
    // One dojo.json this version can't read, such as one a newer Dojo wrote, would otherwise hide
    // every other Dojo from the launcher.
    const listable = (id: DojoId) =>
      get(id).pipe(
        Effect.catch((error) =>
          Effect.logWarning(`Skipped Dojo ${id}: its dojo.json can't be read`, error.cause).pipe(
            Effect.as(Option.none<Dojo>()),
          ),
        ),
      );
    const write = (dojo: Dojo) =>
      encodeDojoFile(toFile(dojo)).pipe(
        Effect.flatMap((text) => writeAtomically(dojoFile(folder(dojo.id)), text)),
        Effect.mapError(toInfrastructureException),
      );
    return DojoRepository.of({
      list: Effect.gen(function* () {
        const ids = yield* listDojoIds(options.root);
        const dojos = yield* Effect.forEach(ids, listable, { concurrency: 8 });
        return dojos.flatMap((dojo) => (Option.isSome(dojo) ? [dojo.value] : []));
      }).pipe(Effect.mapError(toInfrastructureException)),
      get,
      save: (dojo) => write(dojo).pipe(Semaphore.withPermit(lockOf(dojo.id))),
      update: (id, f) =>
        get(id).pipe(
          Effect.flatMap(
            Option.match({
              onNone: () => Effect.succeedNone,
              onSome: (stored) => {
                const updated = f(stored);
                return Effect.as(write(updated), Option.some(updated));
              },
            }),
          ),
          Semaphore.withPermit(lockOf(id)),
        ),
      folder,
    });
  });

// Any other value is a dojo.json this version can't read.
const DojoFile = Schema.fromJsonString(
  Schema.Struct({
    version: Schema.Literal(1),
    topic: DojoTopic,
    createdAt: Schema.DateTimeUtcFromString,
    liveSession: Schema.NullOr(
      Schema.Struct({ id: SessionId, nativeId: Schema.NullOr(SessionNativeId) }),
    ),
    proposal: Schema.NullOr(
      Schema.Struct({
        number: LessonNumber,
        title: Schema.NonEmptyString,
        objective: Schema.NonEmptyString,
        duration: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)),
        warmup: Schema.NullOr(Schema.NonEmptyString),
      }),
    ),
    model: Schema.NullOr(ModelId),
    effort: Schema.NullOr(Effort),
    // Only "archived": true archives: a dojo.json without the field is active.
    archived: Schema.optionalKey(Schema.Boolean),
    // Added within version 1, so a dojo.json written before it reads as not saved yet.
    missionSaved: Schema.optionalKey(Schema.Boolean),
  }),
  { space: 2 },
);
type DojoFile = typeof DojoFile.Type;

const decodeDojoFile = Schema.decodeUnknownEffect(DojoFile);
const encodeDojoFile = Schema.encodeEffect(DojoFile);
const isDojoId = Schema.is(DojoId);

function dojoFile(folder: string): string {
  return join(folder, ".dojo", "dojo.json");
}

function toDojo(id: DojoId, file: DojoFile): Dojo {
  return new Dojo({
    id,
    topic: file.topic,
    liveSession: Option.map(
      Option.fromNullOr(file.liveSession),
      (session) =>
        new LiveSession({ id: session.id, nativeId: Option.fromNullOr(session.nativeId) }),
    ),
    createdAt: file.createdAt,
    model: Option.fromNullOr(file.model),
    effort: Option.fromNullOr(file.effort),
    missionSaved: file.missionSaved ?? false,
    archived: file.archived ?? false,
    proposal: Option.map(
      Option.fromNullOr(file.proposal),
      (proposal) => new LessonProposal({ ...proposal, warmup: Option.fromNullOr(proposal.warmup) }),
    ),
  });
}

function toFile(dojo: Dojo): DojoFile {
  return {
    version: 1,
    topic: dojo.topic,
    createdAt: dojo.createdAt,
    liveSession: Option.getOrNull(
      Option.map(dojo.liveSession, (session) => ({
        id: session.id,
        nativeId: Option.getOrNull(session.nativeId),
      })),
    ),
    proposal: Option.getOrNull(
      Option.map(dojo.proposal, (proposal) => ({
        number: proposal.number,
        title: proposal.title,
        objective: proposal.objective,
        duration: proposal.duration,
        warmup: Option.getOrNull(proposal.warmup),
      })),
    ),
    model: Option.getOrNull(dojo.model),
    effort: Option.getOrNull(dojo.effort),
    archived: dojo.archived,
    missionSaved: dojo.missionSaved,
  };
}

// Only folders named by a Dojo id are Dojos; Finder's .DS_Store and the like are not.
const listDojoIds = (root: string) =>
  Effect.tryPromise(async () => {
    try {
      const entries = await readdir(root, { withFileTypes: true });
      return entries.flatMap((entry) =>
        entry.isDirectory() && isDojoId(entry.name) ? [entry.name] : [],
      );
    } catch (error) {
      if (isMissingFile(error)) return [];
      throw error;
    }
  });

const readIfPresent = (path: string) =>
  Effect.tryPromise(async () => {
    try {
      return Option.some(await readFile(path, "utf8"));
    } catch (error) {
      if (isMissingFile(error)) return Option.none<string>();
      throw error;
    }
  });

// A quit mid-write leaves the temporary file behind, never a half-written dojo.json.
const writeAtomically = (path: string, text: string) =>
  Effect.tryPromise(async () => {
    const temporary = `${path}.${randomUUID()}.tmp`;
    await mkdir(dirname(path), { recursive: true });
    try {
      await writeFile(temporary, text, "utf8");
      await rename(temporary, path);
    } catch (error) {
      await rm(temporary, { force: true });
      throw error;
    }
  });

function isMissingFile(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

function toInfrastructureException(cause: unknown): InfrastructureException {
  return new InfrastructureException({ cause });
}
