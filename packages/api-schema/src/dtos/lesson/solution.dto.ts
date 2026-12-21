import * as Schema from "effect/Schema";

/** A freeform block's solution, as the tutor wrote it in Markdown. */
export const SolutionDto = Schema.Struct({ solution: Schema.String });
export type SolutionDto = typeof SolutionDto.Type;
