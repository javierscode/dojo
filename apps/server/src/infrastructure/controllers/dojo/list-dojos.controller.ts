import type * as Api from "@dojo/api-schema";
import { Effect, Option } from "effect";
import type { SessionSupervisor } from "../../../application/supervisors/session/session.supervisor";
import {
  type ListedDojo,
  listDojos,
} from "../../../application/use-cases/dojo/list-dojos.use-case";
import type { DojoRepository } from "../../../domain/repositories/dojo.repository";

export const listDojosController = (
  _input: unknown,
): Effect.Effect<{ status: number; body: unknown }, never, DojoRepository | SessionSupervisor> =>
  listDojos().pipe(
    Effect.map((listed) => ({ status: 200, body: listed.map(toDojoDto) })),
    Effect.catchTags({
      InfrastructureException: (error) =>
        Effect.logError("dojo.list failed", error.cause).pipe(
          Effect.as({
            status: 500,
            body: { _tag: "InternalError" } satisfies Api.InternalErrorDto,
          }),
        ),
    }),
  );

// The name is the topic until plan 05 reads MISSION.md, and the phase is planning until plan 06.
export function toDojoDto({ dojo, turn }: ListedDojo): Api.DojoDto {
  return {
    id: dojo.id,
    name: dojo.topic,
    phase: "planning",
    turn,
    model: Option.getOrNull(dojo.model),
    effort: Option.getOrNull(dojo.effort),
  };
}
