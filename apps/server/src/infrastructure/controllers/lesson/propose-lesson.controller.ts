import * as Api from "@dojo/api-schema";
import type { DojoId } from "@dojo/api-schema";
import { Effect, Option, Schema, SchemaIssue } from "effect";
import { proposeLesson } from "../../../application/use-cases/lesson/propose-lesson.use-case";
import type { ClientEventRepository } from "../../../domain/repositories/client-event.repository";
import type { DojoRepository } from "../../../domain/repositories/dojo.repository";
import type { LessonProgressRepository } from "../../../domain/repositories/lesson-progress.repository";

/** `propose_lesson`, called by the tutor of `dojoId`'s session; the text is for the tutor. */
export const proposeLessonController = (
  input: unknown,
  dojoId: DojoId,
): Effect.Effect<
  { text: string; isError: boolean },
  never,
  DojoRepository | LessonProgressRepository | ClientEventRepository
> =>
  decodeRequest(input, { errors: "all" }).pipe(
    Effect.flatMap((request) =>
      proposeLesson({
        dojoId,
        title: request.title,
        objective: request.objective,
        duration: request.duration,
        warmup: Option.fromUndefinedOr(request.warmup),
      }),
    ),
    Effect.as({
      text: "Proposal saved. Agree it with the learner in the chat, then write the lesson and call publish_lesson.",
      isError: false,
    }),
    Effect.catchTags({
      SchemaError: (error) =>
        Effect.succeed({
          text: [
            "propose_lesson's input is invalid. Fix it and call it again.",
            ...formatIssue(error.issue).issues.map(
              ({ path, message }) => `${path?.join(".") || "input"}: ${message}`,
            ),
          ].join("\n"),
          isError: true,
        }),
      WarmupRequiredException: () =>
        Effect.succeed({
          text: "warmup is required: say in a sentence what the warm-up covers.",
          isError: true,
        }),
      SessionLessonPublishedException: (error) =>
        Effect.succeed({
          text: `This session already published lesson ${error.number}, and a session teaches one lesson. The next lesson is proposed and agreed in a new session.`,
          isError: true,
        }),
      DojoNotFoundException: () =>
        Effect.succeed({ text: "This Dojo no longer exists.", isError: true }),
      InfrastructureException: (error) =>
        Effect.logError("propose_lesson failed", error.cause).pipe(
          Effect.as({
            text: "The app couldn't save the proposal. Call propose_lesson again.",
            isError: true,
          }),
        ),
    }),
  );

const decodeRequest = Schema.decodeUnknownEffect(Api.ProposeLessonRequestDto);

const formatIssue = SchemaIssue.makeFormatterStandardSchemaV1();
