import * as Api from "@dojo/api-schema";
import { Effect, Schema } from "effect";
import type { SessionSupervisor } from "../../../application/supervisors/session/session.supervisor";
import { stopTurn } from "../../../application/use-cases/session/stop-turn.use-case";
import type { DojoRepository } from "../../../domain/repositories/dojo.repository";

export const stopTurnController = (
  input: unknown,
): Effect.Effect<{ status: number; body: unknown }, never, DojoRepository | SessionSupervisor> =>
  decodeRequest(input).pipe(
    Effect.flatMap(stopTurn),
    Effect.as({ status: 200, body: {} satisfies Api.StopTurnResponseDto }),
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
      TutorNotWorkingException: () =>
        Effect.succeed({
          status: 409,
          body: { _tag: "TutorNotWorking" } satisfies Api.TutorNotWorkingErrorDto,
        }),
      InfrastructureException: (error) =>
        Effect.logError("session.stop failed", error.cause).pipe(
          Effect.as({
            status: 500,
            body: { _tag: "InternalError" } satisfies Api.InternalErrorDto,
          }),
        ),
    }),
  );

const decodeRequest = Schema.decodeUnknownEffect(Api.StopTurnRequestDto);
