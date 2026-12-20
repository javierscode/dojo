import type { ManagedRuntime } from "effect";
import type { ConnectionRepository } from "../../domain/repositories/connection.repository";
import { getConnectionController } from "../controllers/connection/get-connection.controller";
import type { IpcRegistry } from "../electron/ipc-registry";

export const registerConnectionRoutes = (
  registry: IpcRegistry,
  runtime: ManagedRuntime.ManagedRuntime<ConnectionRepository, never>,
): void => {
  registry.register("connection.get", (body) => runtime.runPromise(getConnectionController(body)));
};
