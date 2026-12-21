import type { DojoId, LessonNumber } from "@dojo/api-schema";
import { Effect, Option } from "effect";
import type { FreeformBlock } from "../../../domain/entities/block.entity";
import type { LessonProgress } from "../../../domain/entities/lesson-progress.entity";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { LessonFileRepository } from "../../../domain/repositories/lesson-file.repository";
import { LessonProgressRepository } from "../../../domain/repositories/lesson-progress.repository";
import { ReferenceRepository } from "../../../domain/repositories/reference.repository";
import { type ParsedLesson, parse } from "../../../domain/services/lesson-parser.service";
import { lessonFileName } from "../../../domain/services/lesson-path.service";
import { DojoNotFoundException } from "../../exceptions/dojo/dojo-not-found.exception";
import { FreeformBlockNotFoundException } from "../../exceptions/lesson/freeform-block-not-found.exception";
import { LessonNotFoundException } from "../../exceptions/lesson/lesson-not-found.exception";
import { LessonUnreadableException } from "../../exceptions/lesson/lesson-unreadable.exception";

export type GetLessonRequest = { readonly dojoId: DojoId; readonly number: LessonNumber };

export type LessonReading = {
  readonly number: LessonNumber;
  readonly lesson: ParsedLesson;
  readonly progress: LessonProgress;
};

/**
 * A published lesson's file, read against the rules it was published under, with its progress:
 * where every use case on a published lesson starts.
 */
export const readPublishedLesson = Effect.fn("readPublishedLesson")(function* (
  request: GetLessonRequest,
) {
  const dojos = yield* DojoRepository;
  if (Option.isNone(yield* dojos.get(request.dojoId))) return yield* new DojoNotFoundException();
  const progress = yield* (yield* LessonProgressRepository).get(request.dojoId, request.number);
  if (Option.isNone(progress) || !progress.value.published)
    return yield* new LessonNotFoundException();
  const file = yield* (yield* LessonFileRepository).get(
    request.dojoId,
    lessonFileName(request.number, progress.value.slug),
  );
  if (Option.isNone(file)) return yield* new LessonNotFoundException();
  const references = yield* (yield* ReferenceRepository).list(request.dojoId);
  // Publishing already held it to the warm-up and primary source rules of its time.
  const result = parse(file.value.text, {
    hasEarlierLessons: false,
    references: references.map((reference) => reference.slug),
  });
  if (result._tag === "Issues") return yield* new LessonUnreadableException();
  return {
    number: request.number,
    lesson: result.value,
    progress: progress.value,
  } satisfies LessonReading;
});

/** The published lesson's freeform block that `request` names. */
export const findFreeform = Effect.fn("findFreeform")(function* (request: {
  readonly dojoId: DojoId;
  readonly number: LessonNumber;
  readonly blockId: string;
}) {
  const { lesson } = yield* readPublishedLesson(request);
  const block = lesson.blocks.find(
    (candidate): candidate is FreeformBlock =>
      candidate._tag === "FreeformBlock" && candidate.id === request.blockId,
  );
  if (block === undefined)
    return yield* new FreeformBlockNotFoundException({ blockId: request.blockId });
  return block;
});

/** A published lesson with its progress, for the learner to read and answer. */
export const getLesson = Effect.fn("getLesson")((request: GetLessonRequest) =>
  readPublishedLesson(request),
);
