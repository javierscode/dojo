import type { ManagedRuntime } from "effect";
import type { ExternalLinkRepository } from "../../domain/repositories/external-link.repository";
import { openExternalController } from "../controllers/app/open-external.controller";
import type { IpcRegistry } from "../electron/ipc-registry";

export const registerAppRoutes = (
  registry: IpcRegistry,
  runtime: ManagedRuntime.ManagedRuntime<ExternalLinkRepository, never>,
): void => {
  registry.register("app.openExternal", (body) => runtime.runPromise(openExternalController(body)));
};
