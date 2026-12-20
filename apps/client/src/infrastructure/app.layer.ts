import * as Layer from "effect/Layer";
import * as IpcConnectionRepository from "./repositories/connection/ipc-connection.repository";
import * as IpcDojoRepository from "./repositories/dojo/ipc-dojo.repository";
import * as IpcServerEventRepository from "./repositories/server-event/ipc-server-event.repository";

export const appLayer = Layer.mergeAll(
  IpcConnectionRepository.layer((channel, body) => window.dojo.invoke(channel, body)),
  IpcDojoRepository.layer((channel, body) => window.dojo.invoke(channel, body)),
  IpcServerEventRepository.layer((topic, onEvent) => window.dojo.subscribe(topic, onEvent)),
);
