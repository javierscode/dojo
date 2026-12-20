import * as Api from "@dojo/api-schema";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schedule from "effect/Schedule";
import * as Schema from "effect/Schema";
import { Transcript } from "../../../domain/entities/transcript.entity";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { SessionRepository } from "../../../domain/repositories/session.repository";

export type Invoke = (
  channel: Api.Channel,
  body: unknown,
) => Promise<{ status: number; body: unknown }>;

export const layer = (invoke: Invoke) =>
  Layer.succeed(
    SessionRepository,
    SessionRepository.of({
      transcript: (dojoId) =>
        send(invoke, "session.getTranscript", { dojoId } satisfies Api.GetTranscriptRequestDto, {
          retry: true,
        }).pipe(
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

const decode = <S extends Schema.Decoder<unknown>>(schema: S, body: unknown) =>
  Schema.decodeUnknownEffect(schema)(body).pipe(
    Effect.mapError((cause) => new InfrastructureException({ cause })),
  );

// Only a rejected or timed-out invoke is retried: main has already acted on any answer it sent.
const send = (invoke: Invoke, channel: Api.Channel, body: unknown, options: { retry: boolean }) =>
  Effect.tryPromise({
    try: () => invoke(channel, body),
    catch: (cause) => new InfrastructureException({ cause }),
  }).pipe(
    Effect.timeoutOrElse({
      duration: "10 seconds",
      orElse: () =>
        Effect.fail(new InfrastructureException({ cause: new Error(`${channel} timed out`) })),
    }),
    Effect.retry({ schedule: Schedule.exponential("200 millis"), times: options.retry ? 2 : 0 }),
    Effect.filterOrFail((response) => response.status < 500, unexpected),
  );

function unexpected(response: { status: number; body: unknown }): InfrastructureException {
  return new InfrastructureException({
    cause: new Error(`Unexpected answer ${response.status}: ${JSON.stringify(response.body)}`),
  });
}
