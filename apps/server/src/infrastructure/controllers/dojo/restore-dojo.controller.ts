import * as Api from "@dojo/api-schema";
import { Effect, Schema } from "effect";
import type { SessionSupervisor } from "../../../application/supervisors/session/session.supervisor";
import { restoreDojo } from "../../../application/use-cases/dojo/restore-dojo.use-case";
import type { DojoRepository } from "../../../domain/repositories/dojo.repository";

export const restoreDojoController = (
  input: unknown,
): Effect.Effect<{ status: number; body: unknown }, never, DojoRepository | SessionSupervisor> =>
  decodeRequest(input).pipe(
    Effect.flatMap(restoreDojo),
    Effect.as({ status: 200, body: {} }),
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
        Effect.logError("dojo.restore failed", error.cause).pipe(
          Effect.as({
            status: 500,
            body: { _tag: "InternalError" } satisfies Api.InternalErrorDto,
          }),
        ),
    }),
  );

const decodeRequest = Schema.decodeUnknownEffect(Api.RestoreDojoRequestDto);
