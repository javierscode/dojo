import { type DojoId, LessonNumber } from "@dojo/api-schema";
import { Effect, Option } from "effect";
import { DojoRepository } from "@/domain/repositories/dojo.repository";
import { LessonProgressRepository } from "@/domain/repositories/lesson-progress.repository";
import { DojoNotFoundException } from "@/application/exceptions/dojo/dojo-not-found.exception";
import { LessonNotReviewedException } from "@/application/exceptions/lesson/lesson-not-reviewed.exception";
import { SessionSupervisor } from "@/application/supervisors/session/session.supervisor";

export type StartNextLessonRequest = { readonly dojoId: DojoId };

/**
 * Once the tutor reviewed the live session's lesson and its turn is over, opens a new session to
 * agree the lesson after it, which moves the Dojo back to planning.
 */
export const startNextLesson = Effect.fn("startNextLesson")(function* (
  request: StartNextLessonRequest,
) {
  const dojo = yield* (yield* DojoRepository).get(request.dojoId);
  if (Option.isNone(dojo)) return yield* new DojoNotFoundException();
  const lessons = yield* (yield* LessonProgressRepository).list(request.dojoId);
  // Feedback needs the lesson finished, and finishing dates it.
  const lastLesson = Option.flatMap(dojo.value.liveSession, (session) =>
    Option.flatMap(
      Option.fromUndefinedOr(
        lessons.find((lesson) => lesson.sessionId === session.id && Option.isSome(lesson.feedback)),
      ),
      (lesson) => lesson.finishedAt,
    ),
  );
  if (Option.isNone(lastLesson)) return yield* new LessonNotReviewedException();
  yield* (yield* SessionSupervisor).startNext(dojo.value, lastLesson.value);
  // Numbered as proposeLesson numbers it, so the proposal lands on the page the learner is on.
  const published = lessons.filter((lesson) => lesson.published).map((lesson) => lesson.number);
  return { number: LessonNumber.make(Math.max(0, ...published) + 1) };
});
