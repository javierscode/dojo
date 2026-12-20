import { DojoId, Phase, Turn } from "@dojo/api-schema";
import * as Schema from "effect/Schema";

export class Dojo extends Schema.Class<Dojo, { readonly brand: unique symbol }>("Dojo")({
  id: DojoId,
  name: Schema.String,
  phase: Phase,
  turn: Turn,
}) {}
