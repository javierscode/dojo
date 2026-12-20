import * as Schema from "effect/Schema";
import { TurnFailure } from "../../value-objects/turn-failure.vo";

/** A turn that failed, and, for a usage limit, when the limit resets as an ISO instant. */
export const TranscriptFailureDto = Schema.Struct({
  kind: Schema.Literal("failure"),
  failure: TurnFailure,
  retryAt: Schema.NullOr(Schema.String),
});
export type TranscriptFailureDto = typeof TranscriptFailureDto.Type;
