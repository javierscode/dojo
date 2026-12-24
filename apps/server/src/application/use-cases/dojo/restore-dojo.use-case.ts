import type { DojoId } from "@dojo/api-schema";
import { Effect, Option } from "effect";
import { DojoRepository } from "@/domain/repositories/dojo.repository";
import { DojoNotFoundException } from "@/application/exceptions/dojo/dojo-not-found.exception";
import { SessionSupervisor } from "@/application/supervisors/session/session.supervisor";

export type RestoreDojoRequest = { readonly dojoId: DojoId };

// A session opens only for what the app queued while the Dojo was archived, such as a finished
// lesson's answers; otherwise the next message reopens it, resuming its native id.
export const restoreDojo = Effect.fn("restoreDojo")(function* (request: RestoreDojoRequest) {
  const dojos = yield* DojoRepository;
  const restored = yield* dojos.update(request.dojoId, (dojo) => dojo.restore());
  if (Option.isNone(restored)) return yield* new DojoNotFoundException();
  yield* (yield* SessionSupervisor).sendAppQueue(request.dojoId);
});
