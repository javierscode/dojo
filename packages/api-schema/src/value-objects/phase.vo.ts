import * as Schema from "effect/Schema";

export const Phase = Schema.Literals(["planning", "studying", "reviewing", "ready"]);
export type Phase = typeof Phase.Type;
