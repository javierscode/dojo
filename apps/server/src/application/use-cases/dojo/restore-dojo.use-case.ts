import type { DojoId } from "@dojo/api-schema";
import { Effect, Option } from "effect";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { DojoNotFoundException } from "../../exceptions/dojo/dojo-not-found.exception";

export type RestoreDojoRequest = { readonly dojoId: DojoId };

// No session opens here: the next message reopens it, resuming its native id.
export const restoreDojo = Effect.fn("restoreDojo")(function* (request: RestoreDojoRequest) {
  const dojos = yield* DojoRepository;
  const restored = yield* dojos.update(request.dojoId, (dojo) => dojo.restore());
  if (Option.isNone(restored)) return yield* new DojoNotFoundException();
});
