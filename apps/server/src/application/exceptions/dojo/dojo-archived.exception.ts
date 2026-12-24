import { Schema } from "effect";

export class DojoArchivedException extends Schema.TaggedError<
  DojoArchivedException,
  { readonly brand: unique symbol }
>()("DojoArchivedException", {}) {}
