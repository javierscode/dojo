import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { LessonNumber } from "../../value-objects/lesson-number.vo";
import { Seq } from "../../value-objects/seq.vo";

/** The app told the tutor the learner finished lesson `number`. */
export const LessonFinishedDto = Schema.TaggedStruct("LessonFinished", {
  dojoId: DojoId,
  seq: Seq,
  number: LessonNumber,
});
export type LessonFinishedDto = typeof LessonFinishedDto.Type;
