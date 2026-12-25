import { DojoId, type DojoTopic, type Effort, type ModelId } from '@dojo/api-schema'
import { DateTime, Effect, Option } from 'effect'

import { NoConnectionException } from '@/application/exceptions/dojo/no-connection.exception'
import { SessionSupervisor } from '@/application/supervisors/session/session.supervisor'
import { Dojo } from '@/domain/entities/dojo.entity'
import { InfrastructureException } from '@/domain/exceptions/infrastructure.exception'
import { ConnectionRepository } from '@/domain/repositories/connection.repository'
import { DojoRepository } from '@/domain/repositories/dojo.repository'
import { ProviderRepository } from '@/domain/repositories/provider.repository'

import type { ListedDojo } from './list-dojos.use-case'

export type CreateDojoRequest = {
  readonly topic: DojoTopic
  readonly model: Option.Option<ModelId>
  readonly effort: Option.Option<Effort>
}

// The Dojo is saved before its session opens, because the tutor works inside its folder. So what
// would keep the session from opening is checked first, or a Dojo with no tutor would stay behind.
export const createDojo = Effect.fn('createDojo')(function* (request: CreateDojoRequest) {
  yield* requireConnection()
  yield* requireClaudeCode()
  const dojos = yield* DojoRepository
  const supervisor = yield* SessionSupervisor
  const dojo = Dojo.create({
    id: DojoId.make(crypto.randomUUID()),
    topic: request.topic,
    createdAt: yield* DateTime.now,
    model: request.model,
    effort: request.effort,
  })
  yield* dojos.save(dojo)
  yield* supervisor.start(dojo)
  // A new Dojo has no mission and no lesson yet.
  return {
    dojo,
    phase: 'planning',
    turn: yield* supervisor.turn(dojo.id),
    name: dojo.topic,
    missionSaved: false,
  } satisfies ListedDojo
})

const requireConnection = Effect.fn(function* () {
  const connections = yield* ConnectionRepository
  const connection = yield* connections.get
  if (Option.isNone(connection.credentials)) return yield* new NoConnectionException()
})

const requireClaudeCode = Effect.fn(function* () {
  const provider = yield* ProviderRepository
  const { status } = yield* provider.claudeCode
  if (status !== 'ready')
    return yield* new InfrastructureException({
      cause: new Error(`Dojo can't run on this Mac's Claude Code: it is ${status}.`),
    })
})
