import { LessonNumber } from "@dojo/api-schema";
import * as Schema from "effect/Schema";
import { LessonBlock } from "./lesson.entity";

/** A lesson the tutor is still writing: its title and the blocks written whole so far. */
export const LessonDraft = Schema.Struct({
  number: LessonNumber,
  title: Schema.String,
  blocks: Schema.Array(LessonBlock),
});
export type LessonDraft = typeof LessonDraft.Type;
