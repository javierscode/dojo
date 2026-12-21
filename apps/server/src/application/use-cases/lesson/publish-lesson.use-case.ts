import type * as Api from "@dojo/api-schema";
import type { DojoId, LessonNumber } from "@dojo/api-schema";
import { Effect, Option } from "effect";
import type { Block } from "../../../domain/entities/block.entity";
import type { Dojo } from "../../../domain/entities/dojo.entity";
import type { LessonFile } from "../../../domain/entities/lesson-file.entity";
import { LessonProgress } from "../../../domain/entities/lesson-progress.entity";
import { ClientEventRepository } from "../../../domain/repositories/client-event.repository";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { LessonFileRepository } from "../../../domain/repositories/lesson-file.repository";
import { LessonProgressRepository } from "../../../domain/repositories/lesson-progress.repository";
import { ReferenceRepository } from "../../../domain/repositories/reference.repository";
import { ResourcesRepository } from "../../../domain/repositories/resources.repository";
import { type ParsedLesson, parse } from "../../../domain/services/lesson-parser.service";
import { lessonPathAt } from "../../../domain/services/lesson-path.service";
import { resourcesContract } from "../../../domain/services/resources-contract.service";
import { DojoNotFoundException } from "../../exceptions/dojo/dojo-not-found.exception";
import { LessonFileNotFoundException } from "../../exceptions/lesson/lesson-file-not-found.exception";
import { LessonInvalidException } from "../../exceptions/lesson/lesson-invalid.exception";
import { NoLiveSessionException } from "../../exceptions/lesson/no-live-session.exception";
import { NotALessonPathException } from "../../exceptions/lesson/not-a-lesson-path.exception";
import { SessionLessonPublishedException } from "../../exceptions/lesson/session-lesson-published.exception";

export type PublishLessonRequest = {
  readonly dojoId: DojoId;
  /** As the tutor gave it: relative to the Dojo's folder, or absolute inside it. */
  readonly path: string;
};

export type PublishedLesson = {
  readonly number: LessonNumber;
  readonly lesson: ParsedLesson;
};

/**
 * Publishes the lesson file at `path` as the live session's lesson, once it meets every rule,
 * keeping by block id what the learner already answered, and ends the proposal.
 */
export const publishLesson = Effect.fn("publishLesson")(function* (request: PublishLessonRequest) {
  const dojos = yield* DojoRepository;
  const lessons = yield* LessonFileRepository;
  const progress = yield* LessonProgressRepository;
  const clientEvents = yield* ClientEventRepository;

  const target = yield* lessonPathOf(dojos.folder(request.dojoId), request.path);
  const dojo = yield* findDojo(request.dojoId);
  const sessionId = yield* Option.match(dojo.liveSession, {
    onNone: () => Effect.fail(new NoLiveSessionException()),
    onSome: (session) => Effect.succeed(session.id),
  });
  const published = yield* progress.list(request.dojoId);
  const other = published.find(
    (lesson) => lesson.sessionId === sessionId && lesson.number !== target.number,
  );
  if (other !== undefined)
    return yield* new SessionLessonPublishedException({ number: other.number });

  const file = yield* lessons.get(request.dojoId, target.fileName);
  if (Option.isNone(file))
    return yield* new LessonFileNotFoundException({ path: `lessons/${target.fileName}` });
  const lesson = yield* check(request.dojoId, file.value);

  // Republished from the progress as it stands now: an answer or a finish may have landed since
  // the list.
  const ids = new Set(lesson.blocks.flatMap(idOf));
  const republished = yield* progress.update(request.dojoId, target.number, (stored) =>
    Effect.map(stored.republish(target.slug, ids), (republish) => ({
      progress: republish,
      result: undefined,
    })),
  );
  if (Option.isNone(republished))
    yield* progress.save(
      request.dojoId,
      LessonProgress.publish({ number: target.number, slug: target.slug, sessionId }),
    );
  yield* dojos.update(request.dojoId, (stored) => stored.endProposal());
  yield* clientEvents.publish("dojo", {
    _tag: "LessonPublished",
    dojoId: request.dojoId,
    number: target.number,
  } satisfies Api.LessonPublishedDto);
  return { number: target.number, lesson } satisfies PublishedLesson;
});

// Only a file directly in lessons/, named as a lesson, is one.
const lessonPathOf = (root: string, path: string) =>
  Effect.fromOption(lessonPathAt(root, path)).pipe(
    Effect.mapError(() => new NotALessonPathException()),
  );

const findDojo = Effect.fn(function* (dojoId: DojoId) {
  const dojo: Option.Option<Dojo> = yield* (yield* DojoRepository).get(dojoId);
  if (Option.isNone(dojo)) return yield* new DojoNotFoundException();
  return dojo.value;
});

// The rules that need the rest of the Dojo: earlier lessons, its references and its primary
// source. A RESOURCES.md that breaks its own contract leaves the primary source unchecked.
const check = Effect.fn(function* (dojoId: DojoId, file: LessonFile) {
  const lessons = yield* (yield* LessonFileRepository).list(dojoId);
  const references = yield* (yield* ReferenceRepository).list(dojoId);
  const resources = yield* (yield* ResourcesRepository).get(dojoId);
  const primary = Option.flatMap(resources, ({ text }) => {
    const result = resourcesContract(text);
    return result._tag === "Valid"
      ? Option.fromUndefinedOr(
          [...result.value.toLearnFrom, ...result.value.peopleToAsk].find((entry) => entry.primary)
            ?.url,
        )
      : Option.none();
  });
  const result = parse(file.text, {
    hasEarlierLessons: lessons.some((lesson) => lesson.number < file.number),
    references: references.map((reference) => reference.slug),
    ...Option.match(primary, { onNone: () => ({}), onSome: (url) => ({ primarySourceUrl: url }) }),
  });
  if (result._tag === "Issues")
    return yield* new LessonInvalidException({ issues: result.issues, warnings: result.warnings });
  return result.value;
});

function idOf(block: Block): ReadonlyArray<string> {
  return block._tag === "ProseBlock" || block._tag === "CodeBlock" ? [] : [block.id];
}
