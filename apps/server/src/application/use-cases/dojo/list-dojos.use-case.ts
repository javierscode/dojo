import type { Phase, Turn } from "@dojo/api-schema";
import { DateTime, Effect, Option } from "effect";
import type { Dojo } from "../../../domain/entities/dojo.entity";
import type { LessonProgress } from "../../../domain/entities/lesson-progress.entity";
import type { Mission } from "../../../domain/entities/mission.entity";
import type { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { LessonProgressRepository } from "../../../domain/repositories/lesson-progress.repository";
import { MissionRepository } from "../../../domain/repositories/mission.repository";
import { dojoName } from "../../../domain/services/dojo-name.service";
import { missionContract } from "../../../domain/services/mission-contract.service";
import { phase } from "../../../domain/services/phase.service";
import { SessionSupervisor } from "../../supervisors/session/session.supervisor";

/**
 * A Dojo with its phase, which its live session's lesson gives, its turn, which only the
 * supervisor knows, its name, which its mission gives, and whether its mission was ever saved.
 */
export type ListedDojo = {
  readonly dojo: Dojo;
  readonly phase: Phase;
  readonly turn: Turn;
  readonly name: string;
  readonly missionSaved: boolean;
};

export const listDojos = Effect.fn("listDojos")(function* () {
  const dojos = yield* DojoRepository;
  const supervisor = yield* SessionSupervisor;
  const missions = yield* MissionRepository;
  const progress = yield* LessonProgressRepository;
  const newestFirst = [...(yield* dojos.list)].sort((a, b) =>
    DateTime.Order(b.createdAt, a.createdAt),
  );
  return yield* Effect.forEach(newestFirst, (dojo) =>
    Effect.all({
      // One unreadable lesson or mission shouldn't hide every Dojo: that one lists as planning,
      // under its topic.
      phase: liveSessionLesson(progress, dojo).pipe(
        Effect.map((lesson) => phase({ liveSessionLesson: lesson })),
        Effect.catch((error) =>
          Effect.logError("Reading a Dojo's lessons failed", error.cause).pipe(
            Effect.as<Phase>("planning"),
          ),
        ),
      ),
      turn: supervisor.turn(dojo.id),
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
      Effect.map(({ phase, turn, mission }): ListedDojo => ({
        dojo,
        phase,
        turn,
        name: dojoName(dojo, mission),
        missionSaved: missionSaved(dojo, mission),
      })),
    ),
  );
});

// The lesson published by the session the Dojo talks to now; an earlier session's is history.
function liveSessionLesson(
  progress: LessonProgressRepository["Service"],
  dojo: Dojo,
): Effect.Effect<Option.Option<LessonProgress>, InfrastructureException> {
  return Option.match(dojo.liveSession, {
    onNone: () => Effect.succeedNone,
    onSome: (session) =>
      Effect.map(progress.list(dojo.id), (all) =>
        Option.fromUndefinedOr(all.find((lesson) => lesson.sessionId === session.id)),
      ),
  });
}

// A Dojo from before the app kept the fact counts as saved once its mission meets its contract.
function missionSaved(dojo: Dojo, mission: Option.Option<Mission>): boolean {
  return (
    dojo.missionSaved ||
    Option.exists(mission, ({ text }) => missionContract(text)._tag === "Valid")
  );
}
