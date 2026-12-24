import {
  createContextSelector,
  createContextSetter,
  createSelectiveContext,
} from "react-selective-context";
import type { PendingPassages } from "../../../domain/states/pending-passages.state";

export const PendingPassagesContext = createSelectiveContext<PendingPassages>();

export const usePendingPassages = createContextSelector(PendingPassagesContext);

export const useSetPendingPassages = createContextSetter(PendingPassagesContext);
