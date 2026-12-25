import { join } from 'node:path'

import { ManagedRuntime } from 'effect'
import { app, BrowserWindow, dialog, ipcMain, Menu, protocol } from 'electron'

import { SessionSupervisor } from './application/supervisors/session/session.supervisor'
import { appLayer } from './infrastructure/app.layer'
import { appMenuTemplate } from './infrastructure/electron/app-menu'
import {
  DOJO_BLOCK_SCHEME,
  registerDojoBlockProtocol,
} from './infrastructure/electron/dojo-block.protocol'
import { createElectronIpcRegistry } from './infrastructure/electron/electron-ipc-registry'
import { createMainWindow } from './infrastructure/electron/main-window'
import { quitPrompt } from './infrastructure/electron/quit-prompt'
import { resolveUserDataPath } from './infrastructure/electron/user-data-path'
import {
  claudeFolders,
  findClaudeExecutable,
  shippedClaudeExecutable,
} from './infrastructure/repositories/provider/claude-executable'
import { registerAppRoutes } from './infrastructure/routes/app.routes'
import { registerConnectionRoutes } from './infrastructure/routes/connection.routes'
import { registerDojoRoutes } from './infrastructure/routes/dojo.routes'
import { registerFilesRoutes } from './infrastructure/routes/files.routes'
import { registerLessonRoutes } from './infrastructure/routes/lesson.routes'
import { registerSessionRoutes } from './infrastructure/routes/session.routes'

// userData must be set before ready, or Electron has already opened files under the default.
const userData = resolveUserDataPath({
  env: process.env,
  isPackaged: app.isPackaged,
  appData: app.getPath('appData'),
})
if (userData !== undefined) app.setPath('userData', userData)

// Smoke tests and agents run the app unseen, so it never covers or takes the focus from the
// learner's own apps.
const hidden = process.env['DOJO_HIDDEN'] === '1'
if (hidden && process.platform === 'darwin') app.setActivationPolicy('accessory')

protocol.registerSchemesAsPrivileged([DOJO_BLOCK_SCHEME])

const runtime = ManagedRuntime.make(
  appLayer({
    userData: app.getPath('userData'),
    claudeExecutable: findClaudeExecutable({
      folders: claudeFolders(process.env),
      shipped: shippedClaudeExecutable({
        isPackaged: app.isPackaged,
        resourcesPath: process.resourcesPath,
        arch: process.arch,
      }),
    }),
    // The fake answers without Claude, for smoke tests; a packaged app never reads it.
    fakeProvider: !app.isPackaged && process.env['DOJO_FAKE_PROVIDER'] === '1',
  }),
)

void app.whenReady().then(() => {
  const registry = createElectronIpcRegistry(ipcMain)
  registerConnectionRoutes(registry, runtime)
  registerDojoRoutes(registry, runtime)
  registerSessionRoutes(registry, runtime)
  registerFilesRoutes(registry, runtime)
  registerLessonRoutes(registry, runtime)
  registerAppRoutes(registry, runtime)
  registerDojoBlockProtocol(protocol, runtime)
  Menu.setApplicationMenu(
    Menu.buildFromTemplate(appMenuTemplate(runtime, () => BrowserWindow.getFocusedWindow())),
  )

  createMainWindow({ hidden })
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow({ hidden })
  })

  // Unpackaged, the Dock would show Electron's icon. The pill on this one tells it from Dojo.app.
  // setIcon throws on an image it can't read, so it runs last, once the window is on its way.
  if (!app.isPackaged) app.dock?.setIcon(join(import.meta.dirname, '../../assets/icon-dev.png'))
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

// Counting the working tutors takes a round trip through the runtime, so every quit is held until
// the learner confirms, and the confirmed one goes through. A second ⌘Q while asking is dropped.
let quit: 'running' | 'asking' | 'confirmed' = 'running'
app.on('before-quit', (event) => {
  if (quit === 'confirmed') return
  event.preventDefault()
  if (quit === 'asking') return
  quit = 'asking'
  void runtime
    .runPromise(SessionSupervisor.use((supervisor) => supervisor.countWorking))
    .catch(() => 0)
    .then(confirmQuit)
    // A prompt that cannot show must not keep the learner from quitting.
    .catch(() => true)
    .then((confirmed) => {
      quit = confirmed ? 'confirmed' : 'running'
      // When macOS asks, as on ⌘Q, from the Dock or by a signal, this can run before Electron has
      // finished cancelling the held quit. It would then close the windows and leave Dojo running.
      if (confirmed) setImmediate(() => app.quit())
    })
})

async function confirmQuit(working: number): Promise<boolean> {
  // The dialog shows even when the window doesn't, and nobody is there to answer it.
  if (hidden) return true
  const prompt = quitPrompt(working)
  if (prompt === null) return true
  const options = { message: prompt.message, buttons: [...prompt.buttons], cancelId: 1 }
  const window = BrowserWindow.getFocusedWindow()
  const { response } = await (window === null
    ? dialog.showMessageBox(options)
    : dialog.showMessageBox(window, options))
  return response === 0
}

// Quitting waits for the runtime's finalizers, which Electron would otherwise cut short. The
// windows are already closed by will-quit, and a second app.quit() from there left Dojo running.
app.once('will-quit', (event) => {
  event.preventDefault()
  void runtime.dispose().finally(() => app.exit())
})
