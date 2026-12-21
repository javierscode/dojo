import * as Api from "@dojo/api-schema";
import { Effect, Option, Schema } from "effect";
import {
  type LessonListing,
  listLessons,
} from "../../../application/use-cases/lesson/list-lessons.use-case";
import type { DojoRepository } from "../../../domain/repositories/dojo.repository";

export const listLessonsController = (
  input: unknown,
): Effect.Effect<{ status: number; body: unknown }, never, DojoRepository> =>
  decodeRequest(input).pipe(
    Effect.flatMap(listLessons),
    Effect.map((listings) => ({ status: 200, body: listings.map(toLessonSummaryDto) })),
    Effect.catchTags({
      SchemaError: () =>
        Effect.succeed({
          status: 400,
          body: { _tag: "InvalidRequest" } satisfies Api.InvalidRequestErrorDto,
        }),
      DojoNotFoundException: () =>
        Effect.succeed({
          status: 404,
          body: { _tag: "DojoNotFound" } satisfies Api.DojoNotFoundErrorDto,
        }),
      InfrastructureException: (error) =>
        Effect.logError("lesson.list failed", error.cause).pipe(
          Effect.as({
            status: 500,
            body: { _tag: "InternalError" } satisfies Api.InternalErrorDto,
          }),
        ),
    }),
  );

const decodeRequest = Schema.decodeUnknownEffect(Api.ListLessonsRequestDto);

function toLessonSummaryDto({ proposal }: LessonListing): Api.LessonSummaryDto {
  return {
    number: proposal.number,
    status: "proposed",
    title: proposal.title,
    objective: proposal.objective,
    duration: proposal.duration,
    warmup: Option.getOrNull(proposal.warmup),
  };
}
