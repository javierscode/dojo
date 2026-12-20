import * as Schema from "effect/Schema";

export const Turn = Schema.Literals(["tutor", "learner"]);
export type Turn = typeof Turn.Type;
