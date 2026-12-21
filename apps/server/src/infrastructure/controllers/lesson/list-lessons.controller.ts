import * as Api from "@dojo/api-schema";
import { Effect, Option, Schema } from "effect";
import {
  type LessonListing,
  listLessons,
} from "../../../application/use-cases/lesson/list-lessons.use-case";
import type { DojoRepository } from "../../../domain/repositories/dojo.repository";
import type { LessonFileRepository } from "../../../domain/repositories/lesson-file.repository";
import type { LessonProgressRepository } from "../../../domain/repositories/lesson-progress.repository";

export const listLessonsController = (
  input: unknown,
): Effect.Effect<
  { status: number; body: unknown },
  never,
  DojoRepository | LessonFileRepository | LessonProgressRepository
> =>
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

// A published lesson whose frontmatter no longer reads still lists, under its number.
function toLessonSummaryDto(listing: LessonListing): Api.LessonSummaryDto {
  if (listing._tag === "Agreeing") return { number: listing.number, status: "agreeing" };
  if (listing._tag === "Published")
    return Option.match(listing.frontmatter, {
      onNone: () => ({
        number: listing.number,
        status: "published",
        title: `Lesson ${listing.number}`,
        objective: "",
        duration: 0,
        warmup: null,
      }),
      onSome: (frontmatter) => ({
        number: listing.number,
        status: "published",
        title: frontmatter.title,
        objective: frontmatter.objective,
        duration: frontmatter.duration,
        warmup: null,
      }),
    });
  const { proposal } = listing;
  return {
    number: proposal.number,
    status: "proposed",
    title: proposal.title,
    objective: proposal.objective,
    duration: proposal.duration,
    warmup: Option.getOrNull(proposal.warmup),
  };
}
