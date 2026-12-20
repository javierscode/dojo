import * as Api from "@dojo/api-schema";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { Transcript } from "../../../domain/entities/transcript.entity";
import { SessionRepository } from "../../../domain/repositories/session.repository";
import { decode, type Invoke, send, unexpected } from "../../ipc-transport";

export const layer = (invoke: Invoke) =>
  Layer.succeed(
    SessionRepository,
    SessionRepository.of({
      transcript: (dojoId) =>
        send(invoke, "session.getTranscript", {
          dojoId,
        } satisfies Api.GetTranscriptRequestDto).pipe(
          Effect.flatMap((response) =>
            response.status === 200
              ? decode(Api.TranscriptDto, response.body).pipe(
                  Effect.map((dto) => new Transcript(dto)),
                )
              : Effect.fail(unexpected(response)),
          ),
        ),
      // Never retried: main may have passed the message on before a slow answer timed out.
      send: (input) =>
        send(
          invoke,
          "session.send",
          {
            dojoId: input.dojoId,
            text: Api.MessageText.make(input.message.map((segment) => segment.text).join("")),
          } satisfies Api.SendMessageRequestDto,
          { retry: false },
        ).pipe(
          Effect.flatMap((response) =>
            response.status === 200
              ? decode(Api.SendMessageResponseDto, response.body).pipe(Effect.map((dto) => dto.seq))
              : Effect.fail(unexpected(response)),
          ),
        ),
    }),
  );
