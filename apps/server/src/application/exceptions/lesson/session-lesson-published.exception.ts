import { LessonNumber } from "@dojo/api-schema";
import { Schema } from "effect";

/** The live session already published `number`, and a session publishes one lesson. */
export class SessionLessonPublishedException extends Schema.TaggedError<
  SessionLessonPublishedException,
  { readonly brand: unique symbol }
>()("SessionLessonPublishedException", { number: LessonNumber }) {}
