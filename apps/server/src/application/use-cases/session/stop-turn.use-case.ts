import type { DojoId } from "@dojo/api-schema";
import { Effect, Option } from "effect";
import { DojoRepository } from "@/domain/repositories/dojo.repository";
import { DojoNotFoundException } from "@/application/exceptions/dojo/dojo-not-found.exception";
import { SessionSupervisor } from "@/application/supervisors/session/session.supervisor";

export type StopTurnRequest = { readonly dojoId: DojoId };

export const stopTurn = Effect.fn("stopTurn")(function* (request: StopTurnRequest) {
  yield* requireDojo(request.dojoId);
  const supervisor = yield* SessionSupervisor;
  yield* supervisor.stop(request.dojoId);
});

const requireDojo = Effect.fn(function* (id: DojoId) {
  const dojos = yield* DojoRepository;
  const dojo = yield* dojos.get(id);
  if (Option.isNone(dojo)) return yield* new DojoNotFoundException();
  return dojo.value;
});
