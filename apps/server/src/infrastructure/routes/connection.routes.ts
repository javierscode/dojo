import type { ManagedRuntime } from 'effect'

import type { SessionSupervisor } from '@/application/supervisors/session/session.supervisor'
import type { ConnectionRepository } from '@/domain/repositories/connection.repository'
import type { ProviderRepository } from '@/domain/repositories/provider.repository'
import { checkClaudeCodeLoginController } from '@/infrastructure/controllers/connection/check-claude-code-login.controller'
import { getClaudeCodeController } from '@/infrastructure/controllers/connection/get-claude-code.controller'
import { getConnectionController } from '@/infrastructure/controllers/connection/get-connection.controller'
import { listModelsController } from '@/infrastructure/controllers/connection/list-models.controller'
import { saveApiKeyController } from '@/infrastructure/controllers/connection/save-api-key.controller'
import { useConnectionController } from '@/infrastructure/controllers/connection/use-connection.controller'
import type { IpcRegistry } from '@/infrastructure/electron/ipc-registry'

export const registerConnectionRoutes = (
  registry: IpcRegistry,
  runtime: ManagedRuntime.ManagedRuntime<
    ConnectionRepository | ProviderRepository | SessionSupervisor,
    never
  >,
): void => {
  registry.register('connection.get', (body) => runtime.runPromise(getConnectionController(body)))
  registry.register('connection.getClaudeCode', (body) =>
    runtime.runPromise(getClaudeCodeController(body)),
  )
  registry.register('connection.checkClaudeCodeLogin', (body) =>
    runtime.runPromise(checkClaudeCodeLoginController(body)),
  )
  registry.register('connection.saveApiKey', (body) =>
    runtime.runPromise(saveApiKeyController(body)),
  )
  registry.register('connection.use', (body) => runtime.runPromise(useConnectionController(body)))
  registry.register('connection.listModels', (body) =>
    runtime.runPromise(listModelsController(body)),
  )
}
