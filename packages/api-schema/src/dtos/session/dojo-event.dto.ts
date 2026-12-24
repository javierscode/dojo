import * as Schema from "effect/Schema";
import { LearnerMessageDto } from "./learner-message.dto";
import { SessionStartedDto } from "./session-started.dto";
import { ToolActivityChangedDto } from "./tool-activity-changed.dto";
import { TurnChangedDto } from "./turn-changed.dto";
import { TutorTextDeltaDto } from "./tutor-text-delta.dto";

/** Any event pushed on the `dojo` topic. */
export const DojoEventDto = Schema.Union([
  SessionStartedDto,
  LearnerMessageDto,
  TutorTextDeltaDto,
  TurnChangedDto,
  ToolActivityChangedDto,
]);
export type DojoEventDto = typeof DojoEventDto.Type;
