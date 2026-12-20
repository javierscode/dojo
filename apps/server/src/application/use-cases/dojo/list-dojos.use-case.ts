import type { Turn } from "@dojo/api-schema";
import { DateTime, Effect } from "effect";
import type { Dojo } from "../../../domain/entities/dojo.entity";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { SessionSupervisor } from "../../supervisors/session/session.supervisor";

/** A Dojo with its turn, which only the supervisor knows. */
export type ListedDojo = { readonly dojo: Dojo; readonly turn: Turn };

export const listDojos = Effect.fn("listDojos")(function* () {
  const dojos = yield* DojoRepository;
  const supervisor = yield* SessionSupervisor;
  const newestFirst = [...(yield* dojos.list)].sort((a, b) =>
    DateTime.Order(b.createdAt, a.createdAt),
  );
  return yield* Effect.forEach(newestFirst, (dojo) =>
    Effect.map(supervisor.turn(dojo.id), (turn): ListedDojo => ({ dojo, turn })),
  );
});
