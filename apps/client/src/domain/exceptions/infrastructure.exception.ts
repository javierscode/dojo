import * as Schema from "effect/Schema";

export class InfrastructureException extends Schema.TaggedError<
  InfrastructureException,
  { readonly brand: unique symbol }
>()("InfrastructureException", { cause: Schema.Defect() }) {}
