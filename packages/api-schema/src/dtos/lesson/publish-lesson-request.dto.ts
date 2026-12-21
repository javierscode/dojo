import * as Schema from "effect/Schema";

/** `publish_lesson`'s input; its JSON Schema is what the agent sees of the tool. */
export const PublishLessonRequestDto = Schema.Struct({
  path: Schema.NonEmptyString.annotate({
    description: "The lesson file to publish, under lessons/, such as lessons/0001-ownership.md.",
  }),
});
export type PublishLessonRequestDto = typeof PublishLessonRequestDto.Type;
