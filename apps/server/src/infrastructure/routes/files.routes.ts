import type { ManagedRuntime } from "effect";
import type { DojoRepository } from "../../domain/repositories/dojo.repository";
import type { MissionRepository } from "../../domain/repositories/mission.repository";
import type { ResourcesRepository } from "../../domain/repositories/resources.repository";
import { getMissionController } from "../controllers/files/get-mission.controller";
import { getResourcesController } from "../controllers/files/get-resources.controller";
import type { IpcRegistry } from "../electron/ipc-registry";

export const registerFilesRoutes = (
  registry: IpcRegistry,
  runtime: ManagedRuntime.ManagedRuntime<
    DojoRepository | MissionRepository | ResourcesRepository,
    never
  >,
): void => {
  registry.register("files.getMission", (body) => runtime.runPromise(getMissionController(body)));
  registry.register("files.getResources", (body) =>
    runtime.runPromise(getResourcesController(body)),
  );
};
