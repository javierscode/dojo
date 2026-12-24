import type { DojoId } from "@dojo/api-schema";
import { Effect, Option } from "effect";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { MissionRepository } from "../../../domain/repositories/mission.repository";
import {
  type MissionContent,
  missionContract,
} from "../../../domain/services/mission-contract.service";
import { DojoNotFoundException } from "../../exceptions/dojo/dojo-not-found.exception";

export type GetMissionRequest = { readonly dojoId: DojoId };

/** The mission as its view shows it: its parts, the text of one that breaks its contract, or none. */
export type MissionReading =
  | { readonly _tag: "Valid"; readonly content: MissionContent }
  | { readonly _tag: "Raw"; readonly text: string }
  | { readonly _tag: "Missing" };

export const getMission = Effect.fn("getMission")(function* (request: GetMissionRequest) {
  const dojos = yield* DojoRepository;
  if (Option.isNone(yield* dojos.get(request.dojoId))) return yield* new DojoNotFoundException();
  const missions = yield* MissionRepository;
  const mission = yield* missions.get(request.dojoId);
  if (Option.isNone(mission)) return { _tag: "Missing" } satisfies MissionReading;
  const result = missionContract(mission.value.text);
  return (
    result._tag === "Valid"
      ? { _tag: "Valid", content: result.value }
      : { _tag: "Raw", text: mission.value.text }
  ) satisfies MissionReading;
});
