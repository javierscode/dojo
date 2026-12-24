import {
  createContextSelector,
  createContextSetter,
  createSelectiveContext,
} from "react-selective-context";
import type { LayoutState } from "../../../domain/states/layout.state";

export const LayoutContext = createSelectiveContext<LayoutState>();

export const useLayout = createContextSelector(LayoutContext);

export const useSetLayout = createContextSetter(LayoutContext);
