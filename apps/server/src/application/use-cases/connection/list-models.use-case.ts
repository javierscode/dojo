import { Effect, Option } from 'effect'

import { NoConnectionException } from '@/application/exceptions/dojo/no-connection.exception'
import { ConnectionRepository } from '@/domain/repositories/connection.repository'
import { ProviderRepository } from '@/domain/repositories/provider.repository'

export const listModels = Effect.fn('listModels')(function* () {
  const connections = yield* ConnectionRepository
  const provider = yield* ProviderRepository
  const connection = yield* connections.get
  if (Option.isNone(connection.credentials)) return yield* new NoConnectionException()
  yield* (yield* provider.claudeCode).requireReady()
  return yield* provider.listModels(connection.credentials.value)
})
