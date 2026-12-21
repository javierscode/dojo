import { LessonNumber } from "@dojo/api-schema";
import { Option } from "effect";
import { SessionId } from "../value-objects/session-id.vo";
import { LessonProgress } from "./lesson-progress.entity";

export function create(
  overrides: Partial<ConstructorParameters<typeof LessonProgress>[0]> = {},
): LessonProgress {
  return new LessonProgress({
    number: LessonNumber.make(1),
    slug: "ownership",
    sessionId: SessionId.make("5b8f7c1e-2d3a-4b6c-9e8f-1a2b3c4d5e6f"),
    published: true,
    finished: false,
    finishedAt: Option.none(),
    answers: {},
    uiState: {},
    quizHistory: {},
    feedback: Option.none(),
    ...overrides,
  });
}
