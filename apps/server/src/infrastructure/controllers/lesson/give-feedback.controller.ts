import * as Api from "@dojo/api-schema";
import type { DojoId } from "@dojo/api-schema";
import { Effect, Schema, SchemaIssue } from "effect";
import { giveFeedback } from "../../../application/use-cases/lesson/give-feedback.use-case";
import type { ClientEventRepository } from "../../../domain/repositories/client-event.repository";
import type { DojoRepository } from "../../../domain/repositories/dojo.repository";
import type { LessonFileRepository } from "../../../domain/repositories/lesson-file.repository";
import type { LessonProgressRepository } from "../../../domain/repositories/lesson-progress.repository";
import type { ReferenceRepository } from "../../../domain/repositories/reference.repository";

/** `give_feedback`, called by the tutor of `dojoId`'s session; the text is for the tutor. */
export const giveFeedbackController = (
  input: unknown,
  dojoId: DojoId,
): Effect.Effect<
  { text: string; isError: boolean },
  never,
  | DojoRepository
  | LessonFileRepository
  | LessonProgressRepository
  | ReferenceRepository
  | ClientEventRepository
> =>
  decodeRequest(input, { errors: "all" }).pipe(
    Effect.flatMap((request) => giveFeedback({ dojoId, items: request.items })),
    Effect.as({
      text: "Feedback saved. Sum it up in the chat, then update the learning records.",
      isError: false,
    }),
    Effect.catchTags({
      SchemaError: (error) =>
        invalid(
          formatIssue(error.issue).issues.map(
            ({ path, message }) => `${path?.join(".") || "input"}: ${message}`,
          ),
        ),
      FeedbackBlockNotFoundException: (error) =>
        invalid(
          error.blockIds.map(
            (blockId) =>
              `items: ${blockId} is not a block of lesson ${error.number} that holds an answer.`,
          ),
        ),
      LessonNotFinishedException: (error) =>
        failure(`The learner hasn't finished lesson ${error.number} yet.`),
      NoSessionLessonException: () =>
        failure("This session hasn't published a lesson, so there is nothing to give feedback on."),
      NoLiveSessionException: () =>
        failure("This Dojo has no session open, so there is no lesson to give feedback on."),
      DojoNotFoundException: () => failure("This Dojo no longer exists."),
      LessonNotFoundException: () =>
        failure("This session's lesson file is gone, so there is nothing to give feedback on."),
      LessonUnreadableException: () =>
        Effect.logError("give_feedback found a published lesson that breaks its rules").pipe(
          Effect.andThen(failure("The app couldn't read the lesson. Call give_feedback again.")),
        ),
      InfrastructureException: (error) =>
        Effect.logError("give_feedback failed", error.cause).pipe(
          Effect.andThen(failure("The app couldn't save the feedback. Call give_feedback again.")),
        ),
    }),
  );

const decodeRequest = Schema.decodeUnknownEffect(Api.GiveFeedbackRequestDto);

const formatIssue = SchemaIssue.makeFormatterStandardSchemaV1();

function invalid(lines: ReadonlyArray<string>) {
  return failure(
    ["give_feedback's input is invalid. Fix it and call it again.", ...lines].join("\n"),
  );
}

function failure(text: string) {
  return Effect.succeed({ text, isError: true });
}
