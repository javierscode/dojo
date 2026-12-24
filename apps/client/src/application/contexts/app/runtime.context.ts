import type * as ManagedRuntime from "effect/ManagedRuntime";
import { createContext, useContext } from "react";
import type { ConnectionRepository } from "../../../domain/repositories/connection.repository";
import type { DojoRepository } from "../../../domain/repositories/dojo.repository";
import type { ExternalLinkRepository } from "../../../domain/repositories/external-link.repository";
import type { FilesRepository } from "../../../domain/repositories/files.repository";
import type { LessonRepository } from "../../../domain/repositories/lesson.repository";
import type { SessionRepository } from "../../../domain/repositories/session.repository";
import type { ServerEventRepository } from "../../../domain/repositories/server-event.repository";

export type AppServices =
  | ConnectionRepository
  | DojoRepository
  | ExternalLinkRepository
  | FilesRepository
  | LessonRepository
  | SessionRepository
  | ServerEventRepository;

export type AppRuntime = ManagedRuntime.ManagedRuntime<AppServices, never>;

const RuntimeContext = createContext<AppRuntime | null>(null);

export const RuntimeProvider = RuntimeContext.Provider;

export function useRuntime(): AppRuntime {
  const runtime = useContext(RuntimeContext);
  if (runtime === null) throw new Error("useRuntime needs a RuntimeProvider above it");
  return runtime;
}
