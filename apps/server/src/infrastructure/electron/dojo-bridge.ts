import * as Api from "@dojo/api-schema";
import type { IpcRendererEvent } from "electron";
import * as Schema from "effect/Schema";

type Listener = (event: IpcRendererEvent, payload: unknown) => void;

export interface BridgeIpcRenderer {
  invoke(channel: string, body: unknown): Promise<unknown>;
  on(channel: string, listener: Listener): unknown;
  removeListener(channel: string, listener: Listener): unknown;
}

/** Builds `window.dojo`, the renderer's only way into main. */
export const createDojoBridge = (ipcRenderer: BridgeIpcRenderer) => ({
  // Main sets the app menu, whose accelerators may take a key before the renderer sees it, so the
  // renderer acts on the menu's events instead.
  nativeMenu: true,
  invoke: (channel: unknown, body: unknown): Promise<{ status: number; body: unknown }> => {
    if (!isChannel(channel))
      return Promise.reject(new Error(`Unknown channel: ${String(channel)}`));
    return ipcRenderer.invoke(channel, body) as Promise<{ status: number; body: unknown }>;
  },
  subscribe: (topic: unknown, handler: (event: unknown) => void): (() => void) => {
    if (!isTopic(topic)) throw new Error(`Unknown topic: ${String(topic)}`);
    // The renderer gets the payload alone: the IpcRendererEvent would hand it the sender.
    const listener: Listener = (_event, payload) => handler(payload);
    ipcRenderer.on(topic, listener);
    return () => {
      ipcRenderer.removeListener(topic, listener);
    };
  },
});

const isChannel = Schema.is(Api.Channel);
const isTopic = Schema.is(Api.Topic);
