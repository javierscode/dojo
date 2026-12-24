import type { DojoId, QueuedMessageId } from "@dojo/api-schema";
import { Effect, Option } from "effect";
import { DojoRepository } from "@/domain/repositories/dojo.repository";
import { DojoNotFoundException } from "@/application/exceptions/dojo/dojo-not-found.exception";
import { SessionSupervisor } from "@/application/supervisors/session/session.supervisor";

export type DeleteQueuedMessageRequest = {
  readonly dojoId: DojoId;
  readonly id: QueuedMessageId;
};

export const deleteQueuedMessage = Effect.fn("deleteQueuedMessage")(function* (
  request: DeleteQueuedMessageRequest,
) {
  yield* requireDojo(request.dojoId);
  const supervisor = yield* SessionSupervisor;
  yield* supervisor.deleteQueued(request.dojoId, request.id);
});

const requireDojo = Effect.fn(function* (id: DojoId) {
  const dojos = yield* DojoRepository;
  const dojo = yield* dojos.get(id);
  if (Option.isNone(dojo)) return yield* new DojoNotFoundException();
  return dojo.value;
});
