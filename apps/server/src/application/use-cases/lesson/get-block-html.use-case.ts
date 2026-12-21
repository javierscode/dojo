import type { DojoId, LessonNumber } from "@dojo/api-schema";
import { Effect, Option } from "effect";
import type { Block, CustomBlock } from "../../../domain/entities/block.entity";
import { LessonFileRepository } from "../../../domain/repositories/lesson-file.repository";
import { parseDraft } from "../../../domain/services/lesson-parser.service";
import { SessionSupervisor } from "../../supervisors/session/session.supervisor";

export type GetBlockHtmlRequest = {
  readonly dojoId: DojoId;
  readonly number: LessonNumber;
  readonly blockId: string;
};

/**
 * A `custom` block's HTML, from the lesson the tutor is writing, or else from the lesson's file,
 * published or not. None when neither holds the block whole.
 */
export const getBlockHtml = Effect.fn("getBlockHtml")(function* (request: GetBlockHtmlRequest) {
  // While its Write streams, the file on disk is an older attempt, or not there yet.
  const draft = yield* (yield* SessionSupervisor).draftBlocks(request.dojoId, request.number);
  const blocks = Option.isSome(draft) ? draft.value : yield* fileBlocks(request);
  return Option.fromUndefinedOr(
    blocks.find(
      (block): block is CustomBlock => block._tag === "CustomBlock" && block.id === request.blockId,
    ),
  ).pipe(Option.map((block) => block.html));
});

// A file the tutor wrote but has not published yet still shows as a draft, so its blocks load too,
// as far as they are whole.
const fileBlocks = Effect.fn(function* (request: GetBlockHtmlRequest) {
  const lessons = yield* (yield* LessonFileRepository).list(request.dojoId);
  const file = lessons.find((lesson) => lesson.number === request.number);
  if (file === undefined) return [] as ReadonlyArray<Block>;
  return parseDraft(file.text, { complete: true }).blocks;
});
