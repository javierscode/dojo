import * as Schema from "effect/Schema";

export class TutorNotWorkingException extends Schema.TaggedError<
  TutorNotWorkingException,
  { readonly brand: unique symbol }
>()("TutorNotWorkingException", {}) {}
