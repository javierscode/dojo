import type { ManagedRuntime } from "effect";
import type { SessionSupervisor } from "../../application/supervisors/session/session.supervisor";
import type { DojoRepository } from "../../domain/repositories/dojo.repository";
import type { TranscriptRepository } from "../../domain/repositories/transcript.repository";
import { getTranscriptController } from "../controllers/session/get-transcript.controller";
import { sendMessageController } from "../controllers/session/send-message.controller";
import type { IpcRegistry } from "../electron/ipc-registry";

export const registerSessionRoutes = (
  registry: IpcRegistry,
  runtime: ManagedRuntime.ManagedRuntime<
    DojoRepository | TranscriptRepository | SessionSupervisor,
    never
  >,
): void => {
  registry.register("session.send", (body) => runtime.runPromise(sendMessageController(body)));
  registry.register("session.getTranscript", (body) =>
    runtime.runPromise(getTranscriptController(body)),
  );
};
