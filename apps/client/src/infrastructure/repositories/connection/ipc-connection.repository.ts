import * as Api from "@dojo/api-schema";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schedule from "effect/Schedule";
import * as Schema from "effect/Schema";
import { Connection } from "../../../domain/entities/connection.entity";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { ConnectionRepository } from "../../../domain/repositories/connection.repository";

export type Invoke = (
  channel: Api.Channel,
  body: unknown,
) => Promise<{ status: number; body: unknown }>;

export const layer = (invoke: Invoke) =>
  Layer.succeed(
    ConnectionRepository,
    ConnectionRepository.of({
      get: send(invoke, "connection.get", {}).pipe(
        Effect.flatMap((response) =>
          response.status === 200
            ? decodeConnection(response.body)
            : Effect.fail(unexpected(response)),
        ),
        Effect.map((dto) => new Connection(dto)),
      ),
    }),
  );

const decodeConnection = (body: unknown) =>
  Schema.decodeUnknownEffect(Api.ConnectionDto)(body).pipe(
    Effect.mapError((cause) => new InfrastructureException({ cause })),
  );

// Only a transport failure is retried: any answer below 500 would come back the same.
const send = (invoke: Invoke, channel: Api.Channel, body: unknown) =>
  Effect.tryPromise({
    try: () => invoke(channel, body),
    catch: (cause) => new InfrastructureException({ cause }),
  }).pipe(
    Effect.timeoutOrElse({
      duration: "10 seconds",
      orElse: () =>
        Effect.fail(new InfrastructureException({ cause: new Error(`${channel} timed out`) })),
    }),
    Effect.filterOrFail((response) => response.status < 500, unexpected),
    Effect.retry({ schedule: Schedule.exponential("200 millis"), times: 2 }),
  );

function unexpected(response: { status: number; body: unknown }): InfrastructureException {
  return new InfrastructureException({
    cause: new Error(`Unexpected answer ${response.status}: ${JSON.stringify(response.body)}`),
  });
}
