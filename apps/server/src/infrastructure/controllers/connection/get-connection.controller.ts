import type * as Api from "@dojo/api-schema";
import { Effect, Option } from "effect";
import { getConnection } from "../../../application/use-cases/connection/get-connection.use-case";
import type { ConnectionRepository } from "../../../domain/repositories/connection.repository";

export const getConnectionController = (
  _input: unknown,
): Effect.Effect<{ status: number; body: unknown }, never, ConnectionRepository> =>
  getConnection().pipe(
    Effect.map((connection) => ({
      status: 200,
      body: {
        inUse: Option.getOrNull(connection.inUse),
        hasApiKey: connection.hasApiKey,
      } satisfies Api.ConnectionDto,
    })),
    Effect.catchTags({
      InfrastructureException: (error) =>
        Effect.logError("connection.get failed", error.cause).pipe(
          Effect.as({
            status: 500,
            body: { _tag: "InternalError" } satisfies Api.InternalErrorDto,
          }),
        ),
    }),
  );
