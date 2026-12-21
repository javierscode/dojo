import * as Schema from "effect/Schema";

/** `propose_lesson`'s input; its JSON Schema is what the agent sees of the tool. */
export const ProposeLessonRequestDto = Schema.Struct({
  title: Schema.NonEmptyString.annotate({ description: "The lesson's title, in a few words." }),
  objective: Schema.NonEmptyString.annotate({
    description: "What the learner will be able to do after the lesson, in a sentence.",
  }),
  duration: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)).annotate({
    description: "Estimated minutes.",
  }),
  warmup: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description:
        "What the warm-up covers, in a sentence. Required when the Dojo has earlier lessons.",
    }),
  ),
});
export type ProposeLessonRequestDto = typeof ProposeLessonRequestDto.Type;
