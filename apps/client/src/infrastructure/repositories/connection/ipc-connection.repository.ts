import * as Api from '@dojo/api-schema'
import * as Effect from 'effect/Effect'
import * as Layer from 'effect/Layer'
import * as Schema from 'effect/Schema'

import { ClaudeCode } from '@/domain/entities/claude-code.entity'
import { Connection } from '@/domain/entities/connection.entity'
import { Model } from '@/domain/entities/model.entity'
import { InvalidApiKeyException } from '@/domain/exceptions/invalid-api-key.exception'
import { NoApiKeyException } from '@/domain/exceptions/no-api-key.exception'
import { ConnectionRepository } from '@/domain/repositories/connection.repository'
import {
  decode,
  type Invoke,
  requireClaudeCode,
  send,
  unexpected,
} from '@/infrastructure/ipc-transport'

export const layer = (invoke: Invoke) =>
  Layer.succeed(
    ConnectionRepository,
    ConnectionRepository.of({
      get: send(invoke, 'connection.get', {}).pipe(Effect.flatMap(toConnection)),
      // Main runs each `claude` it finds to read its version, and one may be slow to answer.
      claudeCode: send(invoke, 'connection.getClaudeCode', {}, { timeout: '30 seconds' }).pipe(
        Effect.flatMap((response) =>
          response.status === 200
            ? decode(Api.ClaudeCodeDto, response.body).pipe(
                Effect.map((dto) => new ClaudeCode(dto)),
              )
            : Effect.fail(unexpected(response)),
        ),
      ),
      // The first list starts the Claude CLI, which can take main up to 20 s.
      listModels: send(invoke, 'connection.listModels', {}, { timeout: '30 seconds' }).pipe(
        requireClaudeCode,
        Effect.flatMap((response) =>
          response.status === 200
            ? decode(Schema.Array(Api.ModelDto), response.body).pipe(
                Effect.map((dtos) => dtos.map((dto) => new Model(dto))),
              )
            : Effect.fail(unexpected(response)),
        ),
      ),
      // The probe starts the Claude CLI, which can take main up to 20 s.
      checkClaudeCodeLogin: send(
        invoke,
        'connection.checkClaudeCodeLogin',
        {},
        { timeout: '30 seconds' },
      ).pipe(
        requireClaudeCode,
        Effect.flatMap((response) =>
          response.status === 200
            ? decode(Api.ClaudeCodeLoginDto, response.body).pipe(Effect.map((dto) => dto.found))
            : Effect.fail(unexpected(response)),
        ),
      ),
      saveApiKey: (input) =>
        send(invoke, 'connection.saveApiKey', {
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
        send(invoke, 'connection.use', { method } satisfies Api.UseConnectionRequestDto).pipe(
          Effect.flatMap((response) =>
            response.status === 422
              ? decode(ApplyErrorDto, response.body).pipe(
                  Effect.flatMap((error) =>
                    Effect.fail(
                      error._tag === 'InvalidApiKey'
                        ? new InvalidApiKeyException()
                        : new NoApiKeyException(),
                    ),
                  ),
                )
              : toConnection(response),
          ),
        ),
    }),
  )

const ApplyErrorDto = Schema.Union([Api.InvalidApiKeyErrorDto, Api.NoApiKeyErrorDto])

const toConnection = (response: { status: number; body: unknown }) =>
  response.status === 200
    ? decode(Api.ConnectionDto, response.body).pipe(Effect.map((dto) => new Connection(dto)))
    : Effect.fail(unexpected(response))
