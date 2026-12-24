import { Schema } from "effect";

export class TutorStillWorkingException extends Schema.TaggedError<
  TutorStillWorkingException,
  { readonly brand: unique symbol }
>()("TutorStillWorkingException", {}) {}
