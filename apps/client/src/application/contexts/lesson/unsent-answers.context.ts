import { createContextSelector, createSelectiveContext } from "react-selective-context";
import type { Lesson } from "../../../domain/entities/lesson.entity";
import type { AnswerBlockInput } from "../../../domain/repositories/lesson.repository";

/**
 * Each freeform answer sent to main and not saved yet. It outlives the lesson page, so text whose
 * save failed comes back with the block, and a reveal or a finish sends it first. Written in
 * place, so a save re-renders nothing.
 */
export type UnsentAnswers = Map<string, AnswerBlockInput>;

export const UnsentAnswersContext = createSelectiveContext<UnsentAnswers>();

export const useUnsentAnswers = createContextSelector(UnsentAnswersContext);

export function unsentAnswerKey({ dojoId, number, blockId }: Omit<AnswerBlockInput, "text">) {
  return `${dojoId}/${number}/${blockId}`;
}

// A republish can drop or freeze a block, and main would refuse its answer for good, so only the
// blocks still open in the lesson on screen count.
export function unsentAnswersOf(
  unsent: UnsentAnswers,
  lesson: Lesson | undefined,
  { dojoId, number }: Pick<AnswerBlockInput, "dojoId" | "number">,
): ReadonlyArray<AnswerBlockInput> {
  return (lesson?.blocks ?? []).flatMap((block) => {
    if (block._tag !== "Freeform" || block.solution !== null) return [];
    const answer = unsent.get(unsentAnswerKey({ dojoId, number, blockId: block.id }));
    return answer === undefined ? [] : [answer];
  });
}
