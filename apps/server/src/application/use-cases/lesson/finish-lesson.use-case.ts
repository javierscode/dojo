import type { DojoId, LessonNumber } from "@dojo/api-schema";
import { DateTime, Effect, Option } from "effect";
import { LessonProgressRepository } from "@/domain/repositories/lesson-progress.repository";
import { finishMessage, finishPayload } from "@/domain/services/finish-payload.service";
import { LessonNotFoundException } from "@/application/exceptions/lesson/lesson-not-found.exception";
import { SessionSupervisor } from "@/application/supervisors/session/session.supervisor";
import { readPublishedLesson } from "./get-lesson.use-case";

export type FinishLessonRequest = { readonly dojoId: DojoId; readonly number: LessonNumber };

/** Freezes the lesson's answers and sends them to the tutor, which moves the Dojo to reviewing. */
export const finishLesson = Effect.fn("finishLesson")(function* (request: FinishLessonRequest) {
  const { lesson } = yield* readPublishedLesson(request);
  const supervisor = yield* SessionSupervisor;
  const now = yield* DateTime.now;
  // The answers go to the tutor before the freeze is saved: a send that fails leaves the lesson
  // open to finish again, where a saved freeze would leave the tutor never hearing of it.
  const finished = yield* (yield* LessonProgressRepository).update(
    request.dojoId,
    request.number,
    (progress) =>
      Effect.gen(function* () {
        const frozen = yield* progress.finish(now);
        yield* supervisor.send(request.dojoId, {
          text: finishMessage(request.number, finishPayload(lesson, frozen)),
          lessonFinished: request.number,
        });
        return { progress: frozen, result: undefined };
      }),
  );
  if (Option.isNone(finished)) return yield* new LessonNotFoundException();
});
