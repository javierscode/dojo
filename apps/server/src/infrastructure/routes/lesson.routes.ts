import type { ManagedRuntime } from "effect";
import type { DojoRepository } from "../../domain/repositories/dojo.repository";
import { listLessonsController } from "../controllers/lesson/list-lessons.controller";
import type { IpcRegistry } from "../electron/ipc-registry";

export const registerLessonRoutes = (
  registry: IpcRegistry,
  runtime: ManagedRuntime.ManagedRuntime<DojoRepository, never>,
): void => {
  registry.register("lesson.list", (body) => runtime.runPromise(listLessonsController(body)));
};
