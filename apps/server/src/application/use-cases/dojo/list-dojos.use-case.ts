import type { Turn } from "@dojo/api-schema";
import { DateTime, Effect, Option } from "effect";
import type { Dojo } from "../../../domain/entities/dojo.entity";
import type { Mission } from "../../../domain/entities/mission.entity";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { MissionRepository } from "../../../domain/repositories/mission.repository";
import { dojoName } from "../../../domain/services/dojo-name.service";
import { missionContract } from "../../../domain/services/mission-contract.service";
import { SessionSupervisor } from "../../supervisors/session/session.supervisor";

/**
 * A Dojo with its turn, which only the supervisor knows, its name, which its mission gives, and
 * whether its mission was ever saved.
 */
export type ListedDojo = {
  readonly dojo: Dojo;
  readonly turn: Turn;
  readonly name: string;
  readonly missionSaved: boolean;
};

export const listDojos = Effect.fn("listDojos")(function* () {
  const dojos = yield* DojoRepository;
  const supervisor = yield* SessionSupervisor;
  const missions = yield* MissionRepository;
  const newestFirst = [...(yield* dojos.list)].sort((a, b) =>
    DateTime.Order(b.createdAt, a.createdAt),
  );
  return yield* Effect.forEach(newestFirst, (dojo) =>
    Effect.all({
      turn: supervisor.turn(dojo.id),
      // One unreadable mission shouldn't hide every Dojo; that one lists under its topic.
      mission: missions
        .get(dojo.id)
        .pipe(
          Effect.catch((error) =>
            Effect.logError("Reading a Dojo's mission failed", error.cause).pipe(
              Effect.as(Option.none<Mission>()),
            ),
          ),
        ),
    }).pipe(
      Effect.map(({ turn, mission }): ListedDojo => ({
        dojo,
        turn,
        name: dojoName(dojo, mission),
        missionSaved: missionSaved(dojo, mission),
      })),
    ),
  );
});

// A Dojo from before the app kept the fact counts as saved once its mission meets its contract.
function missionSaved(dojo: Dojo, mission: Option.Option<Mission>): boolean {
  return (
    dojo.missionSaved ||
    Option.exists(mission, ({ text }) => missionContract(text)._tag === "Valid")
  );
}
