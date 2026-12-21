import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";

/** Starts the Dojo's next lesson, once the last is reviewed, in a new session. */
export const StartNextLessonRequestDto = Schema.Struct({ dojoId: DojoId });
export type StartNextLessonRequestDto = typeof StartNextLessonRequestDto.Type;
