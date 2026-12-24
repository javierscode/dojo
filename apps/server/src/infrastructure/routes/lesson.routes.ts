import type { ManagedRuntime } from "effect";
import type { SessionSupervisor } from "@/application/supervisors/session/session.supervisor";
import type { DojoRepository } from "@/domain/repositories/dojo.repository";
import type { LearningRecordRepository } from "@/domain/repositories/learning-record.repository";
import type { LessonFileRepository } from "@/domain/repositories/lesson-file.repository";
import type { LessonProgressRepository } from "@/domain/repositories/lesson-progress.repository";
import type { ReferenceRepository } from "@/domain/repositories/reference.repository";
import type { TranscriptRepository } from "@/domain/repositories/transcript.repository";
import { answerBlockController } from "@/infrastructure/controllers/lesson/answer-block.controller";
import { answerQuizController } from "@/infrastructure/controllers/lesson/answer-quiz.controller";
import { finishLessonController } from "@/infrastructure/controllers/lesson/finish-lesson.controller";
import { getLessonController } from "@/infrastructure/controllers/lesson/get-lesson.controller";
import { listLessonsController } from "@/infrastructure/controllers/lesson/list-lessons.controller";
import { revealSolutionController } from "@/infrastructure/controllers/lesson/reveal-solution.controller";
import { saveBlockAnswerController } from "@/infrastructure/controllers/lesson/save-block-answer.controller";
import { saveBlockStateController } from "@/infrastructure/controllers/lesson/save-block-state.controller";
import { startNextLessonController } from "@/infrastructure/controllers/lesson/start-next-lesson.controller";
import type { IpcRegistry } from "@/infrastructure/electron/ipc-registry";

export const registerLessonRoutes = (
  registry: IpcRegistry,
  runtime: ManagedRuntime.ManagedRuntime<
    | DojoRepository
    | LessonFileRepository
    | LessonProgressRepository
    | ReferenceRepository
    | TranscriptRepository
    | LearningRecordRepository
    | SessionSupervisor,
    never
  >,
): void => {
  registry.register("lesson.list", (body) => runtime.runPromise(listLessonsController(body)));
  registry.register("lesson.get", (body) => runtime.runPromise(getLessonController(body)));
  registry.register("lesson.answerQuiz", (body) => runtime.runPromise(answerQuizController(body)));
  registry.register("lesson.answerBlock", (body) =>
    runtime.runPromise(answerBlockController(body)),
  );
  registry.register("lesson.revealSolution", (body) =>
    runtime.runPromise(revealSolutionController(body)),
  );
  registry.register("lesson.saveBlockAnswer", (body) =>
    runtime.runPromise(saveBlockAnswerController(body)),
  );
  registry.register("lesson.saveBlockState", (body) =>
    runtime.runPromise(saveBlockStateController(body)),
  );
  registry.register("lesson.finish", (body) => runtime.runPromise(finishLessonController(body)));
  registry.register("lesson.startNext", (body) =>
    runtime.runPromise(startNextLessonController(body)),
  );
};
