import type { Phase } from "@dojo/api-schema";
import { Option } from "effect";
import type { LessonProgress } from "@/domain/entities/lesson-progress.entity";

/** Where the Dojo stands in its cycle, from the lesson its live session published, if any. */
export const phase = (input: {
  readonly liveSessionLesson: Option.Option<LessonProgress>;
}): Phase =>
  Option.match(input.liveSessionLesson, {
    onNone: () => "planning",
    onSome: (lesson) => {
      if (!lesson.published) return "planning";
      if (!lesson.finished) return "studying";
      return Option.isSome(lesson.feedback) ? "ready" : "reviewing";
    },
  });
