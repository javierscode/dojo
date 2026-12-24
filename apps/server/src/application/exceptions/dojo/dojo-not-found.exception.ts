import { Schema } from "effect";

export class DojoNotFoundException extends Schema.TaggedError<
  DojoNotFoundException,
  { readonly brand: unique symbol }
>()("DojoNotFoundException", {}) {}
