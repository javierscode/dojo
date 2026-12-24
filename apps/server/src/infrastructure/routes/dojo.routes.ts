import type { ManagedRuntime } from "effect";
import type { SessionSupervisor } from "@/application/supervisors/session/session.supervisor";
import type { ConnectionRepository } from "@/domain/repositories/connection.repository";
import type { DojoRepository } from "@/domain/repositories/dojo.repository";
import type { LessonProgressRepository } from "@/domain/repositories/lesson-progress.repository";
import type { MissionRepository } from "@/domain/repositories/mission.repository";
import type { ProviderRepository } from "@/domain/repositories/provider.repository";
import { archiveDojoController } from "@/infrastructure/controllers/dojo/archive-dojo.controller";
import { createDojoController } from "@/infrastructure/controllers/dojo/create-dojo.controller";
import { listDojosController } from "@/infrastructure/controllers/dojo/list-dojos.controller";
import { restoreDojoController } from "@/infrastructure/controllers/dojo/restore-dojo.controller";
import { setModelAndEffortController } from "@/infrastructure/controllers/dojo/set-model-and-effort.controller";
import type { IpcRegistry } from "@/infrastructure/electron/ipc-registry";

export const registerDojoRoutes = (
  registry: IpcRegistry,
  runtime: ManagedRuntime.ManagedRuntime<
    | ConnectionRepository
    | DojoRepository
    | LessonProgressRepository
    | MissionRepository
    | ProviderRepository
    | SessionSupervisor,
    never
  >,
): void => {
  registry.register("dojo.create", (body) => runtime.runPromise(createDojoController(body)));
  registry.register("dojo.list", (body) => runtime.runPromise(listDojosController(body)));
  registry.register("dojo.setModelAndEffort", (body) =>
    runtime.runPromise(setModelAndEffortController(body)),
  );
  registry.register("dojo.archive", (body) => runtime.runPromise(archiveDojoController(body)));
  registry.register("dojo.restore", (body) => runtime.runPromise(restoreDojoController(body)));
};
