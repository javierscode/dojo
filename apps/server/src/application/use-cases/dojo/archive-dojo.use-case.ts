import type { DojoId } from "@dojo/api-schema";
import { Effect, Option } from "effect";
import { DojoRepository } from "@/domain/repositories/dojo.repository";
import { DojoNotFoundException } from "@/application/exceptions/dojo/dojo-not-found.exception";
import { SessionSupervisor } from "@/application/supervisors/session/session.supervisor";

export type ArchiveDojoRequest = { readonly dojoId: DojoId };

// The flag goes first: the supervisor refuses sends to an archived Dojo under the lock that
// closing then takes, so no message slips in between and starts the tutor again.
export const archiveDojo = Effect.fn("archiveDojo")(function* (request: ArchiveDojoRequest) {
  const dojos = yield* DojoRepository;
  const supervisor = yield* SessionSupervisor;
  const archived = yield* dojos.update(request.dojoId, (dojo) => dojo.archive());
  if (Option.isNone(archived)) return yield* new DojoNotFoundException();
  yield* supervisor.close(request.dojoId);
});
