import * as Api from "@dojo/api-schema";
import { Effect, Schema } from "effect";
import {
  getReference,
  type ReferenceReading,
} from "../../../application/use-cases/files/get-reference.use-case";
import type { DojoRepository } from "../../../domain/repositories/dojo.repository";
import type { ReferenceRepository } from "../../../domain/repositories/reference.repository";

export const getReferenceController = (
  input: unknown,
): Effect.Effect<{ status: number; body: unknown }, never, DojoRepository | ReferenceRepository> =>
  decodeRequest(input).pipe(
    Effect.flatMap(getReference),
    Effect.map((reading) => ({ status: 200, body: toReferenceDto(reading) })),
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
        Effect.logError("files.getReference failed", error.cause).pipe(
          Effect.as({
            status: 500,
            body: { _tag: "InternalError" } satisfies Api.InternalErrorDto,
          }),
        ),
    }),
  );

const decodeRequest = Schema.decodeUnknownEffect(Api.GetReferenceRequestDto);

function toReferenceDto(reading: ReferenceReading): Api.ReferenceDto {
  switch (reading._tag) {
    case "Valid":
      return {
        kind: "valid",
        slug: reading.slug,
        title: reading.content.title,
        markdown: reading.content.body,
      };
    case "Raw":
      return { kind: "raw", slug: reading.slug, markdown: reading.text };
    case "Missing":
      return { kind: "missing" };
  }
}
