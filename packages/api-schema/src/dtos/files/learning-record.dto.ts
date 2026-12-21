import * as Schema from "effect/Schema";
import { RawLearningRecordDto } from "./raw-learning-record.dto";
import { ValidLearningRecordDto } from "./valid-learning-record.dto";

export const LearningRecordDto = Schema.Union([ValidLearningRecordDto, RawLearningRecordDto]);
export type LearningRecordDto = typeof LearningRecordDto.Type;
