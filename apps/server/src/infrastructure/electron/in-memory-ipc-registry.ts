import type * as Api from "@dojo/api-schema";
import type { IpcHandler, IpcRegistry, IpcResponse } from "./ipc-registry";

export interface InMemoryIpcRegistry extends IpcRegistry {
  invoke(channel: Api.Channel, body: unknown): Promise<IpcResponse>;
}

export const createInMemoryIpcRegistry = (): InMemoryIpcRegistry => {
  const handlers = new Map<Api.Channel, IpcHandler>();
  return {
    register: (channel, handler) => {
      // ipcMain.handle throws on a second handler too, so a route test catches a duplicate.
      if (handlers.has(channel)) throw new Error(`${channel} already has a handler`);
      handlers.set(channel, handler);
    },
    invoke: (channel, body) => {
      const handler = handlers.get(channel);
      if (handler === undefined) return Promise.reject(new Error(`${channel} has no handler`));
      return handler(body);
    },
  };
};
