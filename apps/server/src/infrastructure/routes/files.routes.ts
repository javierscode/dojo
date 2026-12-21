import type { ManagedRuntime } from "effect";
import type { DojoRepository } from "../../domain/repositories/dojo.repository";
import type { MissionRepository } from "../../domain/repositories/mission.repository";
import { getMissionController } from "../controllers/files/get-mission.controller";
import type { IpcRegistry } from "../electron/ipc-registry";

export const registerFilesRoutes = (
  registry: IpcRegistry,
  runtime: ManagedRuntime.ManagedRuntime<DojoRepository | MissionRepository, never>,
): void => {
  registry.register("files.getMission", (body) => runtime.runPromise(getMissionController(body)));
};
