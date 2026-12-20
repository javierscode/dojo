import * as Api from "@dojo/api-schema";
import type * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schedule from "effect/Schedule";
import * as Schema from "effect/Schema";
import { Connection } from "../../../domain/entities/connection.entity";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { InvalidApiKeyException } from "../../../domain/exceptions/invalid-api-key.exception";
import { NoApiKeyException } from "../../../domain/exceptions/no-api-key.exception";
import { ConnectionRepository } from "../../../domain/repositories/connection.repository";

export type Invoke = (
  channel: Api.Channel,
  body: unknown,
) => Promise<{ status: number; body: unknown }>;

export const layer = (invoke: Invoke) =>
  Layer.succeed(
    ConnectionRepository,
    ConnectionRepository.of({
      get: send(invoke, "connection.get", {}).pipe(Effect.flatMap(toConnection)),
      // The probe starts the Claude CLI, which can take main up to 20 s.
      checkClaudeCodeLogin: send(invoke, "connection.checkClaudeCodeLogin", {}, "30 seconds").pipe(
        Effect.flatMap((response) =>
          response.status === 200
            ? decode(Api.ClaudeCodeLoginDto, response.body).pipe(Effect.map((dto) => dto.found))
            : Effect.fail(unexpected(response)),
        ),
      ),
      saveApiKey: (input) =>
        send(invoke, "connection.saveApiKey", {
          key: input.key,
        } satisfies Api.SaveApiKeyRequestDto).pipe(
          Effect.flatMap((response) =>
            response.status === 422
              ? decode(Api.InvalidApiKeyErrorDto, response.body).pipe(
                  Effect.flatMap(() => Effect.fail(new InvalidApiKeyException())),
                )
              : toConnection(response),
          ),
        ),
      apply: (method) =>
        send(invoke, "connection.use", { method } satisfies Api.UseConnectionRequestDto).pipe(
          Effect.flatMap((response) =>
            response.status === 422
              ? decode(ApplyErrorDto, response.body).pipe(
                  Effect.flatMap((error) =>
                    Effect.fail(
                      error._tag === "InvalidApiKey"
                        ? new InvalidApiKeyException()
                        : new NoApiKeyException(),
                    ),
                  ),
                )
              : toConnection(response),
          ),
        ),
    }),
  );

const ApplyErrorDto = Schema.Union([Api.InvalidApiKeyErrorDto, Api.NoApiKeyErrorDto]);

const toConnection = (response: { status: number; body: unknown }) =>
  response.status === 200
    ? decode(Api.ConnectionDto, response.body).pipe(Effect.map((dto) => new Connection(dto)))
    : Effect.fail(unexpected(response));

const decode = <S extends Schema.Decoder<unknown>>(schema: S, body: unknown) =>
  Schema.decodeUnknownEffect(schema)(body).pipe(
    Effect.mapError((cause) => new InfrastructureException({ cause })),
  );

// Only a rejected or timed-out invoke is retried: main has already acted on any answer it sent.
const send = (
  invoke: Invoke,
  channel: Api.Channel,
  body: unknown,
  timeout: Duration.Input = "10 seconds",
) =>
  Effect.tryPromise({
    try: () => invoke(channel, body),
    catch: (cause) => new InfrastructureException({ cause }),
  }).pipe(
    Effect.timeoutOrElse({
      duration: timeout,
      orElse: () =>
        Effect.fail(new InfrastructureException({ cause: new Error(`${channel} timed out`) })),
    }),
    Effect.retry({ schedule: Schedule.exponential("200 millis"), times: 2 }),
    Effect.filterOrFail((response) => response.status < 500, unexpected),
  );

function unexpected(response: { status: number; body: unknown }): InfrastructureException {
  return new InfrastructureException({
    cause: new Error(`Unexpected answer ${response.status}: ${JSON.stringify(response.body)}`),
  });
}
