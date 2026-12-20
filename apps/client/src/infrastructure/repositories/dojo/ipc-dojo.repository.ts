import * as Api from "@dojo/api-schema";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schedule from "effect/Schedule";
import * as Schema from "effect/Schema";
import { Dojo } from "../../../domain/entities/dojo.entity";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";

export type Invoke = (
  channel: Api.Channel,
  body: unknown,
) => Promise<{ status: number; body: unknown }>;

export const layer = (invoke: Invoke) =>
  Layer.succeed(
    DojoRepository,
    DojoRepository.of({
      list: send(invoke, "dojo.list", {}, { retry: true }).pipe(
        Effect.flatMap((response) =>
          response.status === 200
            ? decode(Schema.Array(Api.DojoDto), response.body).pipe(
                Effect.map((dtos) => dtos.map((dto) => new Dojo(dto))),
              )
            : Effect.fail(unexpected(response)),
        ),
      ),
      // Never retried: main may have created the Dojo before a slow answer timed out.
      create: (input) =>
        send(invoke, "dojo.create", { topic: input.topic } satisfies Api.CreateDojoRequestDto, {
          retry: false,
        }).pipe(
          Effect.flatMap((response) =>
            response.status === 201
              ? decode(Api.DojoDto, response.body).pipe(Effect.map((dto) => new Dojo(dto)))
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
