import * as Api from "@dojo/api-schema";
import { Effect, Option, Schema } from "effect";
import { listReferences } from "../../../application/use-cases/files/list-references.use-case";
import type { DojoRepository } from "../../../domain/repositories/dojo.repository";
import type { ReferenceRepository } from "../../../domain/repositories/reference.repository";

export const listReferencesController = (
  input: unknown,
): Effect.Effect<{ status: number; body: unknown }, never, DojoRepository | ReferenceRepository> =>
  decodeRequest(input).pipe(
    Effect.flatMap(listReferences),
    Effect.map((summaries) => ({
      status: 200,
      body: summaries.map((summary): Api.ReferenceSummaryDto => ({
        slug: summary.slug,
        title: Option.getOrNull(summary.title),
      })),
    })),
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
        Effect.logError("files.listReferences failed", error.cause).pipe(
          Effect.as({
            status: 500,
            body: { _tag: "InternalError" } satisfies Api.InternalErrorDto,
          }),
        ),
    }),
  );

const decodeRequest = Schema.decodeUnknownEffect(Api.ListReferencesRequestDto);
