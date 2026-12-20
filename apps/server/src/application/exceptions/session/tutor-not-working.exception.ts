import { Schema } from "effect";

export class TutorNotWorkingException extends Schema.TaggedError<
  TutorNotWorkingException,
  { readonly brand: unique symbol }
>()("TutorNotWorkingException", {}) {}
