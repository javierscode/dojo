import type { DojoId } from "@dojo/api-schema";
import {
  createContextSelector,
  createContextSetter,
  createSelectiveContext,
} from "react-selective-context";

/** The Dojo whose first valid mission just moved the interview aside, while the move plays. */
export type MissionArrival = DojoId | null;

export const MissionArrivalContext = createSelectiveContext<MissionArrival>();

export const useMissionArrival = createContextSelector(MissionArrivalContext);

export const useSetMissionArrival = createContextSetter(MissionArrivalContext);
