import type { LessonNumber } from "@dojo/api-schema";
import type { Block } from "../entities/block.entity";
import type { LessonProgress } from "../entities/lesson-progress.entity";

/** One answer-holding block as the Finish message carries it. */
export type FinishEntry =
  | {
      readonly id: string;
      readonly type: "quiz";
      readonly picks: ReadonlyArray<number>;
      readonly gotIt: boolean;
    }
  | {
      readonly id: string;
      readonly type: "freeform";
      readonly text: string;
      readonly revealed: boolean;
    }
  | { readonly id: string; readonly type: "custom"; readonly answer: unknown }
  | {
      readonly id: string;
      readonly type: "quiz" | "freeform" | "custom";
      readonly unanswered: true;
    };

/** Every answer-holding block of the lesson, in its order, with what the learner answered. */
export const finishPayload = (
  lesson: { readonly blocks: ReadonlyArray<Block> },
  progress: LessonProgress,
): ReadonlyArray<FinishEntry> =>
  lesson.blocks.flatMap((block): ReadonlyArray<FinishEntry> => {
    switch (block._tag) {
      case "QuizBlock": {
        const attempts = progress.quizHistory[block.id];
        if (attempts === undefined || attempts.picks.length === 0)
          return [{ id: block.id, type: "quiz", unanswered: true }];
        return [
          {
            id: block.id,
            type: "quiz",
            picks: attempts.picks,
            gotIt: block.outcome(attempts.picks) === "got-it",
          },
        ];
      }
      case "FreeformBlock": {
        const answer = progress.answers[block.id];
        if (answer === undefined || answer.text.trim() === "")
          return [{ id: block.id, type: "freeform", unanswered: true }];
        return [{ id: block.id, type: "freeform", text: answer.text, revealed: answer.revealed }];
      }
      case "CustomBlock":
        // Plan 11 stores what a custom block records; until then it has nothing to send.
        return block.answer ? [{ id: block.id, type: "custom", unanswered: true }] : [];
      case "ProseBlock":
      case "CodeBlock":
        return [];
    }
  });

/** The message that hands the learner's answers to the tutor. */
export const finishMessage = (number: LessonNumber, payload: ReadonlyArray<FinishEntry>): string =>
  [
    `The learner finished lesson ${number}. Their answers, by block:`,
    "",
    "```json",
    JSON.stringify(payload, null, 2),
    "```",
  ].join("\n");
