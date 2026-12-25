import * as Api from '@dojo/api-schema'
import type * as Duration from 'effect/Duration'
import * as Effect from 'effect/Effect'
import * as Schedule from 'effect/Schedule'
import * as Schema from 'effect/Schema'

import { ClaudeCodeUnavailableException } from '@/domain/exceptions/claude-code-unavailable.exception'
import { InfrastructureException } from '@/domain/exceptions/infrastructure.exception'

/** Main's answer to a channel, as `window.dojo.invoke` gives it. */
export type Invoke = (
  channel: Api.Channel,
  body: unknown,
) => Promise<{ status: number; body: unknown }>

/**
 * Invokes `channel` within `timeout`, retrying a rejected or timed-out invoke unless `retry` is
 * false; an answer of 500 or more fails.
 */
export const send = (
  invoke: Invoke,
  channel: Api.Channel,
  body: unknown,
  options: { readonly timeout?: Duration.Input; readonly retry?: boolean } = {},
) =>
  Effect.tryPromise({
    try: () => invoke(channel, body),
    catch: (cause) => new InfrastructureException({ cause }),
  }).pipe(
    Effect.timeoutOrElse({
      duration: options.timeout ?? '10 seconds',
      orElse: () =>
        Effect.fail(new InfrastructureException({ cause: new Error(`${channel} timed out`) })),
    }),
    // Main has already acted on any answer it sent, so only a failed invoke is tried again.
    Effect.retry({
      schedule: Schedule.exponential('200 millis'),
      times: options.retry === false ? 0 : 2,
    }),
    Effect.filterOrFail((response) => response.status < 500, unexpected),
  )

/** Decodes an answer's body, failing as infrastructure when it breaks its DTO. */
export const decode = <S extends Schema.Decoder<unknown>>(schema: S, body: unknown) =>
  Schema.decodeUnknownEffect(schema)(body).pipe(
    Effect.mapError((cause) => new InfrastructureException({ cause })),
  )

/** Fails the answer main gives when no Claude Code on this Mac can run the tutor. */
export const requireClaudeCode = <E, R>(
  answer: Effect.Effect<{ status: number; body: unknown }, E, R>,
) =>
  Effect.filterOrFail(
    answer,
    (response) => !isClaudeCodeUnavailable(response.body),
    () => new ClaudeCodeUnavailableException(),
  )

const isClaudeCodeUnavailable = Schema.is(Api.ClaudeCodeUnavailableErrorDto)

/** An answer the channel does not document. */
export function unexpected(response: { status: number; body: unknown }): InfrastructureException {
  return new InfrastructureException({
    cause: new Error(`Unexpected answer ${response.status}: ${JSON.stringify(response.body)}`),
  })
}
