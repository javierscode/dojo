import { Schema } from "effect";

export class InfrastructureException extends Schema.TaggedError<
  InfrastructureException,
  { readonly brand: unique symbol }
>()("InfrastructureException", { cause: Schema.Defect() }) {}
