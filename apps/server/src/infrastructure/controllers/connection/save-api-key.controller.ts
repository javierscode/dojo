import * as Api from "@dojo/api-schema";
import { Effect, Option, Redacted, Schema } from "effect";
import { saveApiKey } from "../../../application/use-cases/connection/save-api-key.use-case";
import type { SessionSupervisor } from "../../../application/supervisors/session/session.supervisor";
import type { ConnectionRepository } from "../../../domain/repositories/connection.repository";
import type { ProviderRepository } from "../../../domain/repositories/provider.repository";

export const saveApiKeyController = (
  input: unknown,
): Effect.Effect<
  { status: number; body: unknown },
  never,
  ConnectionRepository | ProviderRepository | SessionSupervisor
> =>
  decodeRequest(input).pipe(
    Effect.flatMap((request) => saveApiKey({ key: Redacted.make(request.key) })),
    Effect.map((connection) => ({
      status: 200,
      body: {
        inUse: Option.getOrNull(connection.inUse),
        hasApiKey: connection.hasApiKey,
      } satisfies Api.ConnectionDto,
    })),
    Effect.catchTags({
      SchemaError: () =>
        Effect.succeed({
          status: 400,
          body: { _tag: "InvalidRequest" } satisfies Api.InvalidRequestErrorDto,
        }),
      InvalidApiKeyException: () =>
        Effect.succeed({
          status: 422,
          body: { _tag: "InvalidApiKey" } satisfies Api.InvalidApiKeyErrorDto,
        }),
      InfrastructureException: (error) =>
        Effect.logError("connection.saveApiKey failed", error.cause).pipe(
          Effect.as({
            status: 500,
            body: { _tag: "InternalError" } satisfies Api.InternalErrorDto,
          }),
        ),
    }),
  );

const decodeRequest = Schema.decodeUnknownEffect(Api.SaveApiKeyRequestDto);
