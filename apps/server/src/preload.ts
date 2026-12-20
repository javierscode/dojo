import { contextBridge, ipcRenderer } from "electron";
import { createDojoBridge } from "./infrastructure/electron/dojo-bridge";

contextBridge.exposeInMainWorld("dojo", createDojoBridge(ipcRenderer));
