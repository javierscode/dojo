import type { ManagedRuntime } from "effect";
import type { SessionSupervisor } from "@/application/supervisors/session/session.supervisor";
import type { DojoRepository } from "@/domain/repositories/dojo.repository";
import type { LessonProgressRepository } from "@/domain/repositories/lesson-progress.repository";
import type { TranscriptRepository } from "@/domain/repositories/transcript.repository";
import { deleteQueuedMessageController } from "@/infrastructure/controllers/session/delete-queued-message.controller";
import { getTranscriptController } from "@/infrastructure/controllers/session/get-transcript.controller";
import { retryTurnController } from "@/infrastructure/controllers/session/retry-turn.controller";
import { sendMessageController } from "@/infrastructure/controllers/session/send-message.controller";
import { stopTurnController } from "@/infrastructure/controllers/session/stop-turn.controller";
import type { IpcRegistry } from "@/infrastructure/electron/ipc-registry";

export const registerSessionRoutes = (
  registry: IpcRegistry,
  runtime: ManagedRuntime.ManagedRuntime<
    DojoRepository | LessonProgressRepository | TranscriptRepository | SessionSupervisor,
    never
  >,
): void => {
  registry.register("session.send", (body) => runtime.runPromise(sendMessageController(body)));
  registry.register("session.getTranscript", (body) =>
    runtime.runPromise(getTranscriptController(body)),
  );
  registry.register("session.deleteQueued", (body) =>
    runtime.runPromise(deleteQueuedMessageController(body)),
  );
  registry.register("session.stop", (body) => runtime.runPromise(stopTurnController(body)));
  registry.register("session.retry", (body) => runtime.runPromise(retryTurnController(body)));
};
