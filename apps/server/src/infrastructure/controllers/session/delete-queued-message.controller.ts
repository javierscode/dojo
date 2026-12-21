import * as Api from "@dojo/api-schema";
import { Effect, Schema } from "effect";
import type { SessionSupervisor } from "../../../application/supervisors/session/session.supervisor";
import { deleteQueuedMessage } from "../../../application/use-cases/session/delete-queued-message.use-case";
import type { DojoRepository } from "../../../domain/repositories/dojo.repository";

export const deleteQueuedMessageController = (
  input: unknown,
): Effect.Effect<{ status: number; body: unknown }, never, DojoRepository | SessionSupervisor> =>
  decodeRequest(input).pipe(
    Effect.flatMap(deleteQueuedMessage),
    Effect.as({ status: 200, body: {} satisfies Api.DeleteQueuedMessageResponseDto }),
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
      MessageAlreadySentException: () =>
        Effect.succeed({
          status: 409,
          body: { _tag: "MessageAlreadySent" } satisfies Api.MessageAlreadySentErrorDto,
        }),
      MessageNotDeletableException: () =>
        Effect.succeed({
          status: 409,
          body: { _tag: "MessageNotDeletable" } satisfies Api.MessageNotDeletableErrorDto,
        }),
      InfrastructureException: (error) =>
        Effect.logError("session.deleteQueued failed", error.cause).pipe(
          Effect.as({
            status: 500,
            body: { _tag: "InternalError" } satisfies Api.InternalErrorDto,
          }),
        ),
    }),
  );

const decodeRequest = Schema.decodeUnknownEffect(Api.DeleteQueuedMessageRequestDto);
