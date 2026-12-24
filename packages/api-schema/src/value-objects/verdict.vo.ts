import * as Schema from "effect/Schema";

/** How the tutor judged an answer. */
export const Verdict = Schema.Literals(["correct", "partial", "incorrect"]);
export type Verdict = typeof Verdict.Type;
