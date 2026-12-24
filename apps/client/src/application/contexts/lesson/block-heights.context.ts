import {
  createContextSelector,
  createContextSetter,
  createSelectiveContext,
} from "react-selective-context";
import type { BlockHeights } from "../../../domain/states/block-heights.state";

/** Mounted at the root, so a block's height outlives its lesson's page. */
export const BlockHeightsContext = createSelectiveContext<BlockHeights>();

export const useBlockHeights = createContextSelector(BlockHeightsContext);

export const useSetBlockHeights = createContextSetter(BlockHeightsContext);
