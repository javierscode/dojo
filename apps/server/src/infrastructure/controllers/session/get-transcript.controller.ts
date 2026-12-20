import * as Api from "@dojo/api-schema";
import { Effect, Schema } from "effect";
import type { SessionSupervisor } from "../../../application/supervisors/session/session.supervisor";
import {
  getTranscript,
  type TranscriptSnapshot,
} from "../../../application/use-cases/session/get-transcript.use-case";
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

// The client folds pushed events the same way: a delta extends the tutor's last message unless
// anything has come since, and a tool's later event replaces its line.
function toTranscriptDto({ entries, turn }: TranscriptSnapshot): Api.TranscriptDto {
  const items: Array<Api.TranscriptDto["items"][number]> = [];
  for (const { event } of entries) {
    const last = items.at(-1);
    if (event._tag === "LearnerMessage") {
      items.push({ kind: "message", role: "learner", text: event.text });
    } else if (event._tag === "TutorTextDelta") {
      if (last?.kind === "message" && last.role === "tutor")
        items[items.length - 1] = { ...last, text: last.text + event.text };
      else items.push({ kind: "message", role: "tutor", text: event.text });
    } else if (event._tag === "ToolActivity") {
      const line: Api.TranscriptActivityDto = {
        kind: "activity",
        id: event.id,
        label: event.label,
        status: event.status,
      };
      const at = items.findIndex((item) => item.kind === "activity" && item.id === event.id);
      if (at === -1) items.push(line);
      else items[at] = line;
    }
  }
  return { seq: entries.at(-1)?.seq ?? Api.Seq.make(0), turn, items };
}
