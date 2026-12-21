import { sep } from "node:path";
import type * as Api from "@dojo/api-schema";
import { type DojoId, LessonNumber } from "@dojo/api-schema";
import { Effect, Option, Schema } from "effect";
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
import { insideDojo } from "../../../domain/services/path-policy.service";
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

  const file = yield* lessons.get(request.dojoId, target.number);
  if (Option.isNone(file) || file.value.fileName !== target.fileName)
    return yield* new LessonFileNotFoundException({ path: `lessons/${target.fileName}` });
  const lesson = yield* check(request.dojoId, file.value);

  const ids = new Set(lesson.blocks.flatMap(idOf));
  const existing = published.find((saved) => saved.number === target.number);
  const saved =
    existing === undefined
      ? LessonProgress.publish({ number: target.number, slug: target.slug, sessionId })
      : yield* existing.republish(target.slug, ids);
  yield* progress.save(request.dojoId, saved);
  yield* dojos.update(request.dojoId, (stored) => stored.endProposal());
  yield* clientEvents.publish("dojo", {
    _tag: "LessonPublished",
    dojoId: request.dojoId,
    number: target.number,
  } satisfies Api.LessonPublishedDto);
  return { number: target.number, lesson } satisfies PublishedLesson;
});

const LESSON_FILE = /^(\d+)-(.+)\.md$/;

const isLessonNumber = Schema.is(LessonNumber);

// Only a file directly in lessons/, named as a lesson, is one.
const lessonPathOf = (root: string, path: string) =>
  Option.match(insideDojo(root, path), {
    onNone: () => Effect.fail(new NotALessonPathException()),
    onSome: (inside) => {
      const [folder, fileName = "", ...deeper] = inside.split(sep);
      const [, digits, slug] = LESSON_FILE.exec(fileName) ?? [];
      const number = Number(digits);
      return folder === "lessons" &&
        deeper.length === 0 &&
        slug !== undefined &&
        isLessonNumber(number)
        ? Effect.succeed({ number, slug, fileName })
        : Effect.fail(new NotALessonPathException());
    },
  });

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
