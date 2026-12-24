import * as Schema from "effect/Schema";
import { DojoFileChangedDto } from "../files/dojo-file-changed.dto";
import { DraftDroppedDto } from "../lesson/draft-dropped.dto";
import { DraftUpdatedDto } from "../lesson/draft-updated.dto";
import { FeedbackGivenDto } from "../lesson/feedback-given.dto";
import { LessonProposedDto } from "../lesson/lesson-proposed.dto";
import { LessonPublishedDto } from "../lesson/lesson-published.dto";
import { LearnerMessageDto } from "./learner-message.dto";
import { LessonFinishedDto } from "./lesson-finished.dto";
import { MessageQueuedDto } from "./message-queued.dto";
import { QueuedMessageDeletedDto } from "./queued-message-deleted.dto";
import { QueuedMessageSentDto } from "./queued-message-sent.dto";
import { SessionStartedDto } from "./session-started.dto";
import { ToolActivityChangedDto } from "./tool-activity-changed.dto";
import { TurnChangedDto } from "./turn-changed.dto";
import { TurnFailedDto } from "./turn-failed.dto";
import { TurnStoppedOnQuitDto } from "./turn-stopped-on-quit.dto";
import { TutorTextDeltaDto } from "./tutor-text-delta.dto";

/** Any event pushed on the `dojo` topic. */
export const DojoEventDto = Schema.Union([
  SessionStartedDto,
  LearnerMessageDto,
  LessonFinishedDto,
  TutorTextDeltaDto,
  TurnChangedDto,
  ToolActivityChangedDto,
  MessageQueuedDto,
  QueuedMessageSentDto,
  QueuedMessageDeletedDto,
  TurnFailedDto,
  TurnStoppedOnQuitDto,
  DojoFileChangedDto,
  LessonProposedDto,
  LessonPublishedDto,
  DraftUpdatedDto,
  DraftDroppedDto,
  FeedbackGivenDto,
]);
export type DojoEventDto = typeof DojoEventDto.Type;
