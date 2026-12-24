import { mkdirSync, realpathSync } from 'node:fs'
import { join } from 'node:path'

import { type Effect, Layer } from 'effect'
import { BrowserWindow, safeStorage, shell } from 'electron'

import * as SessionSupervisor from '@/application/supervisors/session/session.supervisor'

import * as ElectronClientEventRepository from './repositories/client-event/electron-client-event.repository'
import * as FsConnectionRepository from './repositories/connection/fs-connection.repository'
import * as FsDojoRepository from './repositories/dojo/fs-dojo.repository'
import * as ElectronExternalLinkRepository from './repositories/external-link/electron-external-link.repository'
import * as FsLearningRecordRepository from './repositories/files/fs-learning-record.repository'
import * as FsMissionRepository from './repositories/files/fs-mission.repository'
import * as FsReferenceRepository from './repositories/files/fs-reference.repository'
import * as FsResourcesRepository from './repositories/files/fs-resources.repository'
import * as FsLessonFileRepository from './repositories/lesson/fs-lesson-file.repository'
import * as FsLessonProgressRepository from './repositories/lesson/fs-lesson-progress.repository'
import type { ClaudeExecutable } from './repositories/provider/claude-executable'
import * as ClaudeProviderRepository from './repositories/provider/claude-provider.repository'
import * as SmokeScript from './repositories/provider/fake-scripts/smoke'
import * as FsTranscriptRepository from './repositories/transcript/fs-transcript.repository'
import * as McpRoutes from './routes/mcp.routes'

export const appLayer = (options: {
  userData: string
  claudeExecutable: Effect.Effect<ClaudeExecutable>
  fakeProvider: boolean
}) => {
  const dojos = FsDojoRepository.layer({ root: dojosRoot(options.userData) })
  return SessionSupervisor.layer.pipe(
    // The MCP server closes after the supervisor, which closes every session first. Without a
    // loopback port no tutor could reach the app's tools, so the app can't run.
    Layer.provideMerge(McpRoutes.tools.pipe(Layer.provideMerge(Layer.orDie(McpRoutes.layer)))),
    Layer.provideMerge(
      Layer.mergeAll(
        FsConnectionRepository.layer({
          path: join(options.userData, 'connection.json'),
          encrypt: (plain) => safeStorage.encryptStringAsync(plain),
          decrypt: async (cipher) =>
            (await safeStorage.decryptStringAsync(Buffer.from(cipher))).result,
        }),
        Layer.mergeAll(
          FsTranscriptRepository.layer,
          FsMissionRepository.layer,
          FsResourcesRepository.layer,
          FsLearningRecordRepository.layer,
          FsReferenceRepository.layer,
          FsLessonFileRepository.layer,
          FsLessonProgressRepository.layer,
        ).pipe(Layer.provideMerge(dojos)),
        ElectronClientEventRepository.layer(() =>
          BrowserWindow.getAllWindows().map((window) => window.webContents),
        ),
        ElectronExternalLinkRepository.layer((url) => shell.openExternal(url)),
        options.fakeProvider
          ? SmokeScript.layer
          : ClaudeProviderRepository.layer({ claudeExecutable: options.claudeExecutable }),
      ),
    ),
  )
}

// The CLI reports paths with symlinks resolved (/var/folders is /private/var/folders on macOS), so
// the Dojo folders must be named the same way for the activity labels to recognise them.
function dojosRoot(userData: string): string {
  mkdirSync(join(userData, 'dojos'), { recursive: true })
  return join(realpathSync(userData), 'dojos')
}
