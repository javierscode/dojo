import type { DojoId } from "@dojo/api-schema";
import { Effect, Option } from "effect";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { DojoNotFoundException } from "../../exceptions/dojo/dojo-not-found.exception";
import { SessionSupervisor } from "../../supervisors/session/session.supervisor";

export type ArchiveDojoRequest = { readonly dojoId: DojoId };

// The tutor's turn stops first, so an archived Dojo never has a tutor working.
export const archiveDojo = Effect.fn("archiveDojo")(function* (request: ArchiveDojoRequest) {
  const dojos = yield* DojoRepository;
  const supervisor = yield* SessionSupervisor;
  if (Option.isNone(yield* dojos.get(request.dojoId))) return yield* new DojoNotFoundException();
  yield* supervisor.close(request.dojoId);
  const archived = yield* dojos.update(request.dojoId, (dojo) => dojo.archive());
  if (Option.isNone(archived)) return yield* new DojoNotFoundException();
});
