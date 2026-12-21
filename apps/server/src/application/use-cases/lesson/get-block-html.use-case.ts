import type { DojoId, LessonNumber } from "@dojo/api-schema";
import { Effect, Option, type Schema } from "effect";
import type { Block, CustomBlock } from "../../../domain/entities/block.entity";
import type { LessonProgress } from "../../../domain/entities/lesson-progress.entity";
import { LessonFileRepository } from "../../../domain/repositories/lesson-file.repository";
import { LessonProgressRepository } from "../../../domain/repositories/lesson-progress.repository";
import { parseDraft } from "../../../domain/services/lesson-parser.service";
import { SessionSupervisor } from "../../supervisors/session/session.supervisor";

export type GetBlockHtmlRequest = {
  readonly dojoId: DojoId;
  readonly number: LessonNumber;
  readonly blockId: string;
};

/**
 * A `custom` block's HTML and what it starts with: whether it is marked `answer`, the answer and
 * UI state it saved, and whether the finished lesson froze its answer.
 */
export type BlockHtml = {
  readonly html: string;
  readonly answerable: boolean;
  readonly answer: Schema.Json;
  readonly state: Schema.Json;
  readonly readOnly: boolean;
};

/**
 * A `custom` block's HTML, from the lesson the tutor is writing, or else from the lesson's file,
 * published or not. None when neither holds the block whole.
 */
export const getBlockHtml = Effect.fn("getBlockHtml")(function* (request: GetBlockHtmlRequest) {
  // While its Write streams, the file on disk is an older attempt, or not there yet.
  const draft = yield* (yield* SessionSupervisor).draftBlocks(request.dojoId, request.number);
  // Nothing in a draft can be answered, so its blocks start with nothing saved.
  if (Option.isSome(draft))
    return Option.map(customBlockOf(draft.value, request.blockId), (block) => htmlOf(block));
  const block = customBlockOf(yield* fileBlocks(request), request.blockId);
  if (Option.isNone(block)) return Option.none<BlockHtml>();
  const progress = yield* (yield* LessonProgressRepository).get(request.dojoId, request.number);
  return Option.some(htmlOf(block.value, Option.getOrUndefined(progress)));
});

// A file the tutor wrote but has not published yet still shows as a draft, so its blocks load too,
// as far as they are whole.
const fileBlocks = Effect.fn(function* (request: GetBlockHtmlRequest) {
  const lessons = yield* (yield* LessonFileRepository).list(request.dojoId);
  const file = lessons.find((lesson) => lesson.number === request.number);
  if (file === undefined) return [] as ReadonlyArray<Block>;
  return parseDraft(file.text, { complete: true }).blocks;
});

function customBlockOf(blocks: ReadonlyArray<Block>, blockId: string): Option.Option<CustomBlock> {
  return Option.fromUndefinedOr(
    blocks.find(
      (block): block is CustomBlock => block._tag === "CustomBlock" && block.id === blockId,
    ),
  );
}

// A finished lesson freezes only answers, so a figure stays live.
function htmlOf(block: CustomBlock, progress?: LessonProgress): BlockHtml {
  return {
    html: block.html,
    answerable: block.answer,
    answer: progress?.customAnswerOf(block.id)?.value ?? null,
    state: progress?.uiState[block.id] ?? null,
    readOnly: block.answer && progress?.finished === true,
  };
}
