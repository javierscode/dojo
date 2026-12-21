import * as Api from "@dojo/api-schema";
import type { DojoId } from "@dojo/api-schema";
import { Effect, Schema, SchemaIssue } from "effect";
import { publishLesson } from "../../../application/use-cases/lesson/publish-lesson.use-case";
import type { ClientEventRepository } from "../../../domain/repositories/client-event.repository";
import type { DojoRepository } from "../../../domain/repositories/dojo.repository";
import type { LessonFileRepository } from "../../../domain/repositories/lesson-file.repository";
import type { LessonProgressRepository } from "../../../domain/repositories/lesson-progress.repository";
import type { ReferenceRepository } from "../../../domain/repositories/reference.repository";
import type { ResourcesRepository } from "../../../domain/repositories/resources.repository";
import type { ContractIssue } from "../../../domain/value-objects/contract-result.vo";

/** `publish_lesson`, called by the tutor of `dojoId`'s session; the text is for the tutor. */
export const publishLessonController = (
  input: unknown,
  dojoId: DojoId,
): Effect.Effect<
  { text: string; isError: boolean },
  never,
  | DojoRepository
  | LessonFileRepository
  | LessonProgressRepository
  | ResourcesRepository
  | ReferenceRepository
  | ClientEventRepository
> =>
  decodeRequest(input, { errors: "all" }).pipe(
    Effect.flatMap((request) => publishLesson({ dojoId, path: request.path })),
    Effect.map(({ number, lesson }) => ({
      // The activity line reads its first line, so it names the lesson.
      text: [
        `Published lesson ${number}, ${lesson.frontmatter.title}.`,
        ...(lesson.warnings.length === 0
          ? []
          : [
              `It has ${count(lesson.warnings.length, "warning")}, worth fixing before the learner starts:`,
              ...lesson.warnings.map(lineOf),
            ]),
      ].join("\n"),
      isError: false,
    })),
    Effect.catchTags({
      SchemaError: (error) =>
        failure(
          [
            "publish_lesson's input is invalid. Fix it and call it again.",
            ...formatIssue(error.issue).issues.map(
              ({ path, message }) => `${path?.join(".") || "input"}: ${message}`,
            ),
          ].join("\n"),
        ),
      NotALessonPathException: () => failure("publish_lesson takes a file under lessons/."),
      LessonFileNotFoundException: (error) =>
        failure(`${error.path} doesn't exist. Write the lesson, then call publish_lesson.`),
      SessionLessonPublishedException: (error) =>
        failure(`This session already published lesson ${error.number}.`),
      LessonFinishedException: (error) =>
        failure(`Lesson ${error.number} is finished, so it can't change.`),
      LessonInvalidException: (error) => {
        const issues = error.issues.length;
        return failure(
          [
            `The lesson has ${count(issues, "issue")}. Fix ${issues === 1 ? "it" : "them"} and call publish_lesson again.`,
            ...error.issues.map(lineOf),
            ...(error.warnings.length === 0
              ? []
              : [
                  `It also has ${count(error.warnings.length, "warning")}, worth fixing:`,
                  ...error.warnings.map(lineOf),
                ]),
          ].join("\n"),
        );
      },
      NoLiveSessionException: () =>
        failure("This Dojo has no session open, so there is no lesson to publish."),
      DojoNotFoundException: () => failure("This Dojo no longer exists."),
      InfrastructureException: (error) =>
        Effect.logError("publish_lesson failed", error.cause).pipe(
          Effect.andThen(
            failure("The app couldn't publish the lesson. Call publish_lesson again."),
          ),
        ),
    }),
  );

const decodeRequest = Schema.decodeUnknownEffect(Api.PublishLessonRequestDto);

const formatIssue = SchemaIssue.makeFormatterStandardSchemaV1();

function failure(text: string) {
  return Effect.succeed({ text, isError: true });
}

function lineOf(issue: ContractIssue): string {
  return `line ${issue.line}: ${issue.message}`;
}

function count(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}
