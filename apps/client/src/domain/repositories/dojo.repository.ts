import { type DojoId, DojoTopic, Effort, ModelId } from '@dojo/api-schema'
import * as Context from 'effect/Context'
import type * as Effect from 'effect/Effect'
import * as Schema from 'effect/Schema'

import type { Dojo } from '@/domain/entities/dojo.entity'
import type { ClaudeCodeUnavailableException } from '@/domain/exceptions/claude-code-unavailable.exception'
import type { EffortNotSupportedException } from '@/domain/exceptions/effort-not-supported.exception'
import type { InfrastructureException } from '@/domain/exceptions/infrastructure.exception'

/** A null model or effort leaves it to Claude. */
export const CreateDojoInput = Schema.Struct({
  topic: DojoTopic,
  model: Schema.NullOr(ModelId),
  effort: Schema.NullOr(Effort),
})
export type CreateDojoInput = typeof CreateDojoInput.Type

export const ModelAndEffort = Schema.Struct({
  model: ModelId,
  effort: Schema.NullOr(Effort),
})
export type ModelAndEffort = typeof ModelAndEffort.Type

export type SetModelAndEffortInput = ModelAndEffort & { readonly dojoId: DojoId }

export class DojoRepository extends Context.Service<
  DojoRepository,
  {
    /** Newest first. */
    readonly list: Effect.Effect<ReadonlyArray<Dojo>, InfrastructureException>
    /** Creates the Dojo and starts its tutor on the kickoff. */
    readonly create: (
      input: CreateDojoInput,
    ) => Effect.Effect<Dojo, ClaudeCodeUnavailableException | InfrastructureException>
    /** Stores the Dojo's choice; its live session takes it from the tutor's next turn. */
    readonly setModelAndEffort: (
      input: SetModelAndEffortInput,
    ) => Effect.Effect<
      ModelAndEffort,
      ClaudeCodeUnavailableException | EffortNotSupportedException | InfrastructureException
    >
    /** Archives the Dojo, stopping its tutor's turn; its files stay. */
    readonly archive: (id: DojoId) => Effect.Effect<void, InfrastructureException>
    /** Brings an archived Dojo back as it was. */
    readonly restore: (id: DojoId) => Effect.Effect<void, InfrastructureException>
  }
>()('client/domain/repositories/DojoRepository') {}
