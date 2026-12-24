import type { ManagedRuntime } from "effect";
import type { DojoRepository } from "@/domain/repositories/dojo.repository";
import type { LearningRecordRepository } from "@/domain/repositories/learning-record.repository";
import type { MissionRepository } from "@/domain/repositories/mission.repository";
import type { ReferenceRepository } from "@/domain/repositories/reference.repository";
import type { ResourcesRepository } from "@/domain/repositories/resources.repository";
import { getMissionController } from "@/infrastructure/controllers/files/get-mission.controller";
import { getReferenceController } from "@/infrastructure/controllers/files/get-reference.controller";
import { getResourcesController } from "@/infrastructure/controllers/files/get-resources.controller";
import { listLearningRecordsController } from "@/infrastructure/controllers/files/list-learning-records.controller";
import { listReferencesController } from "@/infrastructure/controllers/files/list-references.controller";
import type { IpcRegistry } from "@/infrastructure/electron/ipc-registry";

export const registerFilesRoutes = (
  registry: IpcRegistry,
  runtime: ManagedRuntime.ManagedRuntime<
    | DojoRepository
    | MissionRepository
    | ResourcesRepository
    | LearningRecordRepository
    | ReferenceRepository,
    never
  >,
): void => {
  registry.register("files.getMission", (body) => runtime.runPromise(getMissionController(body)));
  registry.register("files.getResources", (body) =>
    runtime.runPromise(getResourcesController(body)),
  );
  registry.register("files.listLearningRecords", (body) =>
    runtime.runPromise(listLearningRecordsController(body)),
  );
  registry.register("files.listReferences", (body) =>
    runtime.runPromise(listReferencesController(body)),
  );
  registry.register("files.getReference", (body) =>
    runtime.runPromise(getReferenceController(body)),
  );
};
