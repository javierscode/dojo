import { DojoId, Effort, ModelId, Phase, Turn } from "@dojo/api-schema";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

export class Dojo extends Schema.Class<Dojo, { readonly brand: unique symbol }>("Dojo")({
  id: DojoId,
  name: Schema.String,
  phase: Phase,
  turn: Turn,
  /** The last model chosen; null until one is, which leaves it to Claude. */
  model: Schema.NullOr(ModelId).pipe(Schema.withConstructorDefault(Effect.succeed(null))),
  /** Null is Default: the model uses its own level. */
  effort: Schema.NullOr(Effort).pipe(Schema.withConstructorDefault(Effect.succeed(null))),
  /** Once the tutor saved a valid mission, the interview stays aside, whatever it writes since. */
  missionSaved: Schema.Boolean.pipe(Schema.withConstructorDefault(Effect.succeed(false))),
  /** Archived Dojos keep their files and list apart, under "Archived". */
  archived: Schema.Boolean.pipe(Schema.withConstructorDefault(Effect.succeed(false))),
}) {}
