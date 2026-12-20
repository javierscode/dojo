import { app, BrowserWindow, ipcMain, Menu } from "electron";
import { ManagedRuntime } from "effect";
import { appLayer } from "./infrastructure/app.layer";
import { appMenuTemplate } from "./infrastructure/electron/app-menu";
import { createElectronIpcRegistry } from "./infrastructure/electron/electron-ipc-registry";
import { createMainWindow } from "./infrastructure/electron/main-window";
import { resolveUserDataPath } from "./infrastructure/electron/user-data-path";
import { resolveClaudeExecutable } from "./infrastructure/repositories/provider/claude-executable";
import { registerConnectionRoutes } from "./infrastructure/routes/connection.routes";
import { registerDojoRoutes } from "./infrastructure/routes/dojo.routes";
import { registerSessionRoutes } from "./infrastructure/routes/session.routes";

// userData must be set before ready, or Electron has already opened files under the default.
const userData = resolveUserDataPath({
  env: process.env,
  isPackaged: app.isPackaged,
  appData: app.getPath("appData"),
});
if (userData !== undefined) app.setPath("userData", userData);

const runtime = ManagedRuntime.make(
  appLayer({
    userData: app.getPath("userData"),
    claudeExecutable: resolveClaudeExecutable({
      isPackaged: app.isPackaged,
      resourcesPath: process.resourcesPath,
      arch: process.arch,
    }),
    // The fake answers without Claude, for smoke tests; a packaged app never reads it.
    fakeProvider: !app.isPackaged && process.env["DOJO_FAKE_PROVIDER"] === "1",
  }),
);

void app.whenReady().then(() => {
  const registry = createElectronIpcRegistry(ipcMain);
  registerConnectionRoutes(registry, runtime);
  registerDojoRoutes(registry, runtime);
  registerSessionRoutes(registry, runtime);
  Menu.setApplicationMenu(Menu.buildFromTemplate(appMenuTemplate(runtime)));

  createMainWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

// Quitting waits for the runtime's finalizers, which Electron would otherwise cut short. The
// windows are already closed by will-quit, and a second app.quit() from there left Dojo running.
app.once("will-quit", (event) => {
  event.preventDefault();
  void runtime.dispose().finally(() => app.exit());
});
