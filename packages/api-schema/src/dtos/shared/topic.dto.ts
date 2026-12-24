import * as Schema from "effect/Schema";

export const Topic = Schema.Literals(["app"]);
export type Topic = typeof Topic.Type;
