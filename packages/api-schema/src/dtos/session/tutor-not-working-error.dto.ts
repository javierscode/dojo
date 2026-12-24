import * as Schema from "effect/Schema";

export const TutorNotWorkingErrorDto = Schema.TaggedStruct("TutorNotWorking", {});
export type TutorNotWorkingErrorDto = typeof TutorNotWorkingErrorDto.Type;
