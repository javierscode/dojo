import { ApiKey, type ConnectionMethod } from '@dojo/api-schema'
import * as Context from 'effect/Context'
import type * as Effect from 'effect/Effect'
import * as Schema from 'effect/Schema'

import type { ClaudeCode } from '@/domain/entities/claude-code.entity'
import type { Connection } from '@/domain/entities/connection.entity'
import type { Model } from '@/domain/entities/model.entity'
import type { ClaudeCodeUnavailableException } from '@/domain/exceptions/claude-code-unavailable.exception'
import type { InfrastructureException } from '@/domain/exceptions/infrastructure.exception'
import type { InvalidApiKeyException } from '@/domain/exceptions/invalid-api-key.exception'
import type { NoApiKeyException } from '@/domain/exceptions/no-api-key.exception'

export const SaveApiKeyInput = Schema.Struct({ key: ApiKey })
export type SaveApiKeyInput = typeof SaveApiKeyInput.Type

export class ConnectionRepository extends Context.Service<
  ConnectionRepository,
  {
    readonly get: Effect.Effect<Connection, InfrastructureException>
    /** Looks for Claude Code on this Mac again each time it runs. */
    readonly claudeCode: Effect.Effect<ClaudeCode, InfrastructureException>
    /** The models the connection in use offers, in Claude's order. */
    readonly listModels: Effect.Effect<
      ReadonlyArray<Model>,
      ClaudeCodeUnavailableException | InfrastructureException
    >
    /** Looks for a Claude Code login on this Mac, changing nothing; true when one is found. */
    readonly checkClaudeCodeLogin: Effect.Effect<
      boolean,
      ClaudeCodeUnavailableException | InfrastructureException
    >
    /** Checks the key with Anthropic, then stores it and puts it in use. */
    readonly saveApiKey: (
      input: SaveApiKeyInput,
    ) => Effect.Effect<Connection, InvalidApiKeyException | InfrastructureException>
    /** Puts a method in use; the API key is checked again first. */
    readonly apply: (
      method: ConnectionMethod,
    ) => Effect.Effect<
      Connection,
      InvalidApiKeyException | NoApiKeyException | InfrastructureException
    >
  }
>()('client/domain/repositories/ConnectionRepository') {}
