import * as Api from "@dojo/api-schema";
import { Effect, Schema } from "effect";
import type { SessionSupervisor } from "../../../application/supervisors/session/session.supervisor";
import {
  getTranscript,
  type TranscriptSnapshot,
} from "../../../application/use-cases/session/get-transcript.use-case";
import type { TranscriptEvent } from "../../../domain/entities/transcript-entry.entity";
import type { DojoRepository } from "../../../domain/repositories/dojo.repository";
import type { TranscriptRepository } from "../../../domain/repositories/transcript.repository";

export const getTranscriptController = (
  input: unknown,
): Effect.Effect<
  { status: number; body: unknown },
  never,
  DojoRepository | TranscriptRepository | SessionSupervisor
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

function toTranscriptDto({ entries, turn }: TranscriptSnapshot): Api.TranscriptDto {
  return {
    seq: entries.at(-1)?.seq ?? Api.Seq.make(0),
    turn,
    items: entries.reduce<Api.TranscriptDto["items"]>(
      (items, { event }) => Api.applyToTranscriptItems(items, toItemsEvent(event)),
      [],
    ),
  };
}

// Main stores a tool's activity under the name the client receives it by.
function toItemsEvent(event: TranscriptEvent): Api.TranscriptItemsEvent {
  return event._tag === "ToolActivity" ? { ...event, _tag: "ToolActivityChanged" } : event;
}
