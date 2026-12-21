import * as Api from "@dojo/api-schema";
import { Effect, Option, Schema } from "effect";
import type { SessionSupervisor } from "../../../application/supervisors/session/session.supervisor";
import {
  getTranscript,
  type TranscriptSnapshot,
} from "../../../application/use-cases/session/get-transcript.use-case";
import type { DojoRepository } from "../../../domain/repositories/dojo.repository";
import type { LessonProgressRepository } from "../../../domain/repositories/lesson-progress.repository";
import type { TranscriptRepository } from "../../../domain/repositories/transcript.repository";
import { conversationOf, datedConversationOf } from "../../../domain/services/conversation.service";

export const getTranscriptController = (
  input: unknown,
): Effect.Effect<
  { status: number; body: unknown },
  never,
  DojoRepository | LessonProgressRepository | TranscriptRepository | SessionSupervisor
> =>
  decodeRequest(input).pipe(
    Effect.flatMap(getTranscript),
    Effect.map((snapshot) => ({ status: 200, body: toTranscriptDto(snapshot) })),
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
      SessionNotFoundException: () =>
        Effect.succeed({
          status: 404,
          body: { _tag: "SessionNotFound" } satisfies Api.SessionNotFoundErrorDto,
        }),
      InfrastructureException: (error) =>
        Effect.logError("session.getTranscript failed", error.cause).pipe(
          Effect.as({
            status: 500,
            body: { _tag: "InternalError" } satisfies Api.InternalErrorDto,
          }),
        ),
    }),
  );

const decodeRequest = Schema.decodeUnknownEffect(Api.GetTranscriptRequestDto);

// Only a closed session is read whole, so only its rows can say which day each part came on.
function toTranscriptDto({
  entries,
  turn,
  closed,
  previous,
}: TranscriptSnapshot): Api.TranscriptDto {
  return {
    seq: entries.at(-1)?.seq ?? Api.Seq.make(0),
    turn,
    ...(closed ? datedConversationOf(entries) : conversationOf(entries)),
    previous: Option.getOrNull(previous),
  };
}
