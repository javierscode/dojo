import * as Api from '@dojo/api-schema'
import * as Effect from 'effect/Effect'
import * as Layer from 'effect/Layer'
import * as Schema from 'effect/Schema'

import { Dojo } from '@/domain/entities/dojo.entity'
import { EffortNotSupportedException } from '@/domain/exceptions/effort-not-supported.exception'
import { DojoRepository } from '@/domain/repositories/dojo.repository'
import { decode, type Invoke, send, unexpected } from '@/infrastructure/ipc-transport'

export const layer = (invoke: Invoke) =>
  Layer.succeed(
    DojoRepository,
    DojoRepository.of({
      list: send(invoke, 'dojo.list', {}).pipe(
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
        send(
          invoke,
          'dojo.create',
          {
            topic: input.topic,
            model: input.model,
            effort: input.effort,
          } satisfies Api.CreateDojoRequestDto,
          // Main looks for the Claude CLI and opens a session on it, and either may be slow.
          { retry: false, timeout: '30 seconds' },
        ).pipe(
          Effect.flatMap((response) =>
            response.status === 201
              ? decode(Api.DojoDto, response.body).pipe(Effect.map((dto) => new Dojo(dto)))
              : Effect.fail(unexpected(response)),
          ),
        ),
      setModelAndEffort: (input) =>
        send(
          invoke,
          'dojo.setModelAndEffort',
          {
            dojoId: input.dojoId,
            model: input.model,
            effort: input.effort,
          } satisfies Api.SetModelAndEffortRequestDto,
          // Main checks the choice against the models, which may start a Claude CLI to list them.
          { timeout: '30 seconds' },
        ).pipe(
          Effect.flatMap((response) => {
            switch (response.status) {
              case 200:
                return decode(Api.ModelAndEffortDto, response.body)
              case 422:
                return decode(Api.EffortNotSupportedErrorDto, response.body).pipe(
                  Effect.flatMap(() => Effect.fail(new EffortNotSupportedException())),
                )
              default:
                return Effect.fail(unexpected(response))
            }
          }),
        ),
      archive: (id) =>
        send(invoke, 'dojo.archive', { dojoId: id } satisfies Api.ArchiveDojoRequestDto).pipe(
          Effect.flatMap((response) =>
            response.status === 200 ? Effect.void : Effect.fail(unexpected(response)),
          ),
        ),
      restore: (id) =>
        send(invoke, 'dojo.restore', { dojoId: id } satisfies Api.RestoreDojoRequestDto).pipe(
          Effect.flatMap((response) =>
            response.status === 200 ? Effect.void : Effect.fail(unexpected(response)),
          ),
        ),
    }),
  )
