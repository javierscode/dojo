import type { ManagedRuntime } from "effect";
import type { SessionSupervisor } from "../../application/supervisors/session/session.supervisor";
import type { ConnectionRepository } from "../../domain/repositories/connection.repository";
import type { DojoRepository } from "../../domain/repositories/dojo.repository";
import { createDojoController } from "../controllers/dojo/create-dojo.controller";
import { listDojosController } from "../controllers/dojo/list-dojos.controller";
import type { IpcRegistry } from "../electron/ipc-registry";

export const registerDojoRoutes = (
  registry: IpcRegistry,
  runtime: ManagedRuntime.ManagedRuntime<
    ConnectionRepository | DojoRepository | SessionSupervisor,
    never
  >,
): void => {
  registry.register("dojo.create", (body) => runtime.runPromise(createDojoController(body)));
  registry.register("dojo.list", (body) => runtime.runPromise(listDojosController(body)));
};
