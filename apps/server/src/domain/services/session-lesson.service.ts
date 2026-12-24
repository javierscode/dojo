import { Option } from "effect";
import type { Dojo } from "@/domain/entities/dojo.entity";
import type { LessonProgress } from "@/domain/entities/lesson-progress.entity";

/** A lesson is closed once the Dojo's live session is no longer the one that published it. */
export const isClosed = (lesson: LessonProgress, dojo: Dojo): boolean =>
  !Option.exists(dojo.liveSession, (live) => live.id === lesson.sessionId);
