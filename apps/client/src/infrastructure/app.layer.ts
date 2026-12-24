import * as Layer from "effect/Layer";
import * as IpcConnectionRepository from "./repositories/connection/ipc-connection.repository";
import * as IpcDojoRepository from "./repositories/dojo/ipc-dojo.repository";
import * as IpcExternalLinkRepository from "./repositories/external-link/ipc-external-link.repository";
import * as IpcFilesRepository from "./repositories/files/ipc-files.repository";
import * as IpcLessonRepository from "./repositories/lesson/ipc-lesson.repository";
import * as IpcSessionRepository from "./repositories/session/ipc-session.repository";
import * as IpcServerEventRepository from "./repositories/server-event/ipc-server-event.repository";

export const appLayer = Layer.mergeAll(
  IpcConnectionRepository.layer((channel, body) => window.dojo.invoke(channel, body)),
  IpcDojoRepository.layer((channel, body) => window.dojo.invoke(channel, body)),
  IpcSessionRepository.layer((channel, body) => window.dojo.invoke(channel, body)),
  IpcFilesRepository.layer((channel, body) => window.dojo.invoke(channel, body)),
  IpcLessonRepository.layer((channel, body) => window.dojo.invoke(channel, body)),
  IpcExternalLinkRepository.layer((channel, body) => window.dojo.invoke(channel, body)),
  IpcServerEventRepository.layer((topic, onEvent) => window.dojo.subscribe(topic, onEvent)),
);
