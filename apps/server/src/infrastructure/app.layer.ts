import { join } from "node:path";
import { BrowserWindow, safeStorage } from "electron";
import { Layer } from "effect";
import * as ElectronClientEventRepository from "./repositories/client-event/electron-client-event.repository";
import * as FsConnectionRepository from "./repositories/connection/fs-connection.repository";

export const appLayer = (options: { userData: string }) =>
  Layer.mergeAll(
    FsConnectionRepository.layer({
      path: join(options.userData, "connection.json"),
      encrypt: (plain) => safeStorage.encryptStringAsync(plain),
      decrypt: async (cipher) => (await safeStorage.decryptStringAsync(Buffer.from(cipher))).result,
    }),
    ElectronClientEventRepository.layer(() =>
      BrowserWindow.getAllWindows().map((window) => window.webContents),
    ),
  );
