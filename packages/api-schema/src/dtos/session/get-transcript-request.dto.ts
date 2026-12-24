import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { SessionId } from "../../value-objects/session-id.vo";

/** Without `sessionId`, the live session's transcript. */
export const GetTranscriptRequestDto = Schema.Struct({
  dojoId: DojoId,
  sessionId: Schema.optionalKey(SessionId),
});
export type GetTranscriptRequestDto = typeof GetTranscriptRequestDto.Type;
