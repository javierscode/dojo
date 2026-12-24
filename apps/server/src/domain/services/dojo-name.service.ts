import { Option } from "effect";
import type { Dojo } from "@/domain/entities/dojo.entity";
import type { Mission } from "@/domain/entities/mission.entity";
import { missionContract } from "./mission-contract.service";

/** The mission's heading once the mission meets its contract, else the topic as typed. */
export const dojoName = (dojo: Dojo, mission: Option.Option<Mission>): string =>
  Option.match(mission, {
    onNone: () => dojo.topic,
    onSome: ({ text }) => {
      const result = missionContract(text);
      return result._tag === "Valid" ? result.value.name : dojo.topic;
    },
  });
