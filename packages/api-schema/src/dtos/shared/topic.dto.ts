import * as Schema from "effect/Schema";

export const Topic = Schema.Literals(["app", "dojo"]);
export type Topic = typeof Topic.Type;
