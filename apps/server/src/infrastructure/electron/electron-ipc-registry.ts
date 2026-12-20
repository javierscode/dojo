import type { IpcMain } from "electron";
import type { IpcRegistry } from "./ipc-registry";

export const createElectronIpcRegistry = (ipcMain: Pick<IpcMain, "handle">): IpcRegistry => ({
  register: (channel, handler) => {
    ipcMain.handle(channel, (_event, body: unknown) => handler(body));
  },
});
