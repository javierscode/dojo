import { Layer, ManagedRuntime } from 'effect'
import { describe, expect, it } from 'vitest'

import * as SessionSupervisor from '@/application/supervisors/session/session.supervisor'
import { createInMemoryIpcRegistry } from '@/infrastructure/electron/in-memory-ipc-registry'
import * as InMemoryClientEventRepository from '@/infrastructure/repositories/client-event/in-memory-client-event.repository'
import * as InMemoryConnectionRepository from '@/infrastructure/repositories/connection/in-memory-connection.repository'
import * as InMemoryDojoRepository from '@/infrastructure/repositories/dojo/in-memory-dojo.repository'
import * as InMemoryLearningRecordRepository from '@/infrastructure/repositories/files/in-memory-learning-record.repository'
import * as InMemoryMissionRepository from '@/infrastructure/repositories/files/in-memory-mission.repository'
import * as InMemoryLessonProgressRepository from '@/infrastructure/repositories/lesson/in-memory-lesson-progress.repository'
import * as InMemoryMcpServerRepository from '@/infrastructure/repositories/mcp-server/in-memory-mcp-server.repository'
import * as InMemoryProviderRepository from '@/infrastructure/repositories/provider/in-memory-provider.repository'
import * as InMemoryTranscriptRepository from '@/infrastructure/repositories/transcript/in-memory-transcript.repository'

import { registerConnectionRoutes } from './connection.routes'

describe('connectionRoutes', () => {
  describe('given a valid request', () => {
    it('should reach getConnectionController on connection.get', async () => {
      // Given
      const { registry, runtime } = registered()

      // When
      const response = await registry.invoke('connection.get', {}).finally(() => runtime.dispose())

      // Then
      expect(response).toEqual({ status: 200, body: { inUse: null, hasApiKey: false } })
    })

    it('should reach getClaudeCodeController on connection.getClaudeCode', async () => {
      // Given
      const { registry, runtime } = registered()

      // When
      const response = await registry
        .invoke('connection.getClaudeCode', {})
        .finally(() => runtime.dispose())

      // Then
      expect(response).toEqual({
        status: 200,
        body: { status: 'ready', installed: '2.1.100', required: '2.1.100' },
      })
    })

    it('should reach checkClaudeCodeLoginController on connection.checkClaudeCodeLogin', async () => {
      // Given
      const { registry, runtime } = registered()

      // When
      const response = await registry
        .invoke('connection.checkClaudeCodeLogin', {})
        .finally(() => runtime.dispose())

      // Then
      expect(response).toEqual({ status: 200, body: { found: true } })
    })

    it('should reach saveApiKeyController on connection.saveApiKey', async () => {
      // Given
      const { registry, runtime } = registered()

      // When
      const response = await registry
        .invoke('connection.saveApiKey', { key: 'sk-ant-good' })
        .finally(() => runtime.dispose())

      // Then
      expect(response).toEqual({ status: 200, body: { inUse: 'api-key', hasApiKey: true } })
    })

    it('should reach useConnectionController on connection.use', async () => {
      // Given
      const { registry, runtime } = registered()

      // When
      const response = await registry
        .invoke('connection.use', { method: 'claude-code' })
        .finally(() => runtime.dispose())

      // Then
      expect(response).toEqual({ status: 200, body: { inUse: 'claude-code', hasApiKey: false } })
    })

    it('should reach listModelsController on connection.listModels', async () => {
      // Given
      const { registry, runtime } = registered()
      await registry.invoke('connection.use', { method: 'claude-code' })

      // When
      const response = await registry
        .invoke('connection.listModels', {})
        .finally(() => runtime.dispose())

      // Then
      expect(response).toEqual({ status: 200, body: [] })
    })
  })
})

function registered() {
  const registry = createInMemoryIpcRegistry()
  const runtime = ManagedRuntime.make(
    SessionSupervisor.layer.pipe(
      Layer.provideMerge(
        Layer.mergeAll(
          InMemoryConnectionRepository.layer,
          InMemoryProviderRepository.layer,
          InMemoryDojoRepository.layer,
          InMemoryTranscriptRepository.layer,
          InMemoryClientEventRepository.layer,
          InMemoryLearningRecordRepository.layer,
          InMemoryMissionRepository.layer,
          InMemoryMcpServerRepository.layer,
          InMemoryLessonProgressRepository.layer,
        ),
      ),
    ),
  )
  registerConnectionRoutes(registry, runtime)
  return { registry, runtime }
}
