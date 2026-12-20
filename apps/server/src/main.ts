import { app, BrowserWindow } from "electron";
import { createMainWindow } from "./infrastructure/electron/main-window";
import { resolveUserDataPath } from "./infrastructure/electron/user-data-path";

// userData must be set before ready, or Electron has already opened files under the default.
const userData = resolveUserDataPath({
  env: process.env,
  isPackaged: app.isPackaged,
  appData: app.getPath("appData"),
});
if (userData !== undefined) app.setPath("userData", userData);

void app.whenReady().then(() => {
  createMainWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
