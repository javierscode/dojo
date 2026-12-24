import * as Api from "@dojo/api-schema";
import { Effect, Schema } from "effect";
import { openExternal } from "../../../application/use-cases/app/open-external.use-case";
import type { ExternalLinkRepository } from "../../../domain/repositories/external-link.repository";

export const openExternalController = (
  input: unknown,
): Effect.Effect<{ status: number; body: unknown }, never, ExternalLinkRepository> =>
  decodeRequest(input).pipe(
    Effect.flatMap(openExternal),
    Effect.as({ status: 200, body: {} satisfies Api.OpenExternalResponseDto }),
    Effect.catchTags({
      SchemaError: () =>
        Effect.succeed({
          status: 400,
          body: { _tag: "InvalidRequest" } satisfies Api.InvalidRequestErrorDto,
        }),
      InfrastructureException: (error) =>
        Effect.logError("app.openExternal failed", error.cause).pipe(
          Effect.as({
            status: 500,
            body: { _tag: "InternalError" } satisfies Api.InternalErrorDto,
          }),
        ),
    }),
  );

const decodeRequest = Schema.decodeUnknownEffect(Api.OpenExternalRequestDto);
