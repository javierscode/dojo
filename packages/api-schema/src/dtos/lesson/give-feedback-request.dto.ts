import * as Schema from "effect/Schema";
import { Verdict } from "../../value-objects/verdict.vo";

/** `give_feedback`'s input; its JSON Schema is what the agent sees of the tool. */
export const GiveFeedbackRequestDto = Schema.Struct({
  items: Schema.Array(
    Schema.Struct({
      blockId: Schema.NonEmptyString.annotate({
        description:
          "The id of a block the learner answers: a quiz, freeform or custom answer block.",
      }),
      verdict: Verdict.annotate({ description: "How the learner did on that block." }),
      comment: Schema.String.annotate({
        description: "What the learner reads under the block, in a sentence or two.",
      }),
    }),
  ).annotate({ description: "One item per block you give feedback on." }),
});
export type GiveFeedbackRequestDto = typeof GiveFeedbackRequestDto.Type;
