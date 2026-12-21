import type { DojoId, LessonNumber } from "@dojo/api-schema";
import { Effect, Option } from "effect";
import type { CustomBlock, FreeformBlock } from "../../../domain/entities/block.entity";
import type { Dojo } from "../../../domain/entities/dojo.entity";
import type { LessonProgress } from "../../../domain/entities/lesson-progress.entity";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { LearningRecordRepository } from "../../../domain/repositories/learning-record.repository";
import { LessonFileRepository } from "../../../domain/repositories/lesson-file.repository";
import { LessonProgressRepository } from "../../../domain/repositories/lesson-progress.repository";
import { ReferenceRepository } from "../../../domain/repositories/reference.repository";
import { TranscriptRepository } from "../../../domain/repositories/transcript.repository";
import { summaryOf } from "../../../domain/services/conversation.service";
import { learningRecordContract } from "../../../domain/services/learning-record-contract.service";
import { type ParsedLesson, parse } from "../../../domain/services/lesson-parser.service";
import { lessonFileName } from "../../../domain/services/lesson-path.service";
import { isClosed } from "../../../domain/services/session-lesson.service";
import { DojoNotFoundException } from "../../exceptions/dojo/dojo-not-found.exception";
import { CustomBlockNotFoundException } from "../../exceptions/lesson/custom-block-not-found.exception";
import { FreeformBlockNotFoundException } from "../../exceptions/lesson/freeform-block-not-found.exception";
import { LessonNotFoundException } from "../../exceptions/lesson/lesson-not-found.exception";
import { LessonUnreadableException } from "../../exceptions/lesson/lesson-unreadable.exception";

export type GetLessonRequest = { readonly dojoId: DojoId; readonly number: LessonNumber };

export type LessonReading = {
  readonly dojo: Dojo;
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
  const dojo = yield* (yield* DojoRepository).get(request.dojoId);
  if (Option.isNone(dojo)) return yield* new DojoNotFoundException();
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
    dojo: dojo.value,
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

/** The published lesson's `custom` block that `request` names, figure or answer block. */
export const findCustom = Effect.fn("findCustom")(function* (request: {
  readonly dojoId: DojoId;
  readonly number: LessonNumber;
  readonly blockId: string;
}) {
  const { lesson } = yield* readPublishedLesson(request);
  const block = lesson.blocks.find(
    (candidate): candidate is CustomBlock =>
      candidate._tag === "CustomBlock" && candidate.id === request.blockId,
  );
  if (block === undefined)
    return yield* new CustomBlockNotFoundException({ blockId: request.blockId });
  return block;
});

/**
 * A published lesson as its page reads it. Once closed, it carries what its session left behind;
 * an open lesson's session is still talking, so it has neither.
 */
export type LessonPageReading = LessonReading & {
  readonly closed: boolean;
  /** All the tutor says in its first turn after its feedback. */
  readonly summary: Option.Option<string>;
  /** The numbers of the learning records that name this lesson, lowest first. */
  readonly addedRecords: ReadonlyArray<number>;
};

/** A published lesson with its progress, for the learner to read and answer. */
export const getLesson = Effect.fn("getLesson")(function* (request: GetLessonRequest) {
  const reading = yield* readPublishedLesson(request);
  if (!isClosed(reading.progress, reading.dojo))
    return {
      ...reading,
      closed: false,
      summary: Option.none(),
      addedRecords: [],
    } satisfies LessonPageReading;
  return {
    ...reading,
    closed: true,
    summary: yield* readSummary(request.dojoId, reading.progress),
    addedRecords: yield* readAddedRecords(request),
  } satisfies LessonPageReading;
});

const readSummary = Effect.fn(function* (dojoId: DojoId, progress: LessonProgress) {
  const { feedback, sessionId } = progress;
  if (Option.isNone(feedback)) return Option.none<string>();
  const entries = yield* (yield* TranscriptRepository).read(dojoId, sessionId);
  return summaryOf(entries, feedback.value.givenAt);
});

const readAddedRecords = Effect.fn(function* (request: GetLessonRequest) {
  const records = yield* (yield* LearningRecordRepository).list(request.dojoId);
  const existing = records.map((record) => record.number);
  return records.flatMap((record) => {
    const result = learningRecordContract({
      text: record.text,
      fileName: record.fileName,
      existing,
    });
    return result._tag === "Valid" && Option.contains(result.value.lesson, request.number)
      ? [result.value.number]
      : [];
  });
});
