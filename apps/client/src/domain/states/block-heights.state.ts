/**
 * The height each `custom` block last reported, by its URL, while the app runs. A block loading
 * again holds that height in its skeleton, so the lesson doesn't jump.
 */
export type BlockHeights = ReadonlyMap<string, number>;

export const initialBlockHeights: BlockHeights = new Map();

/** No frame is shorter, so a block that draws nothing yet still shows where it is. */
export const MIN_BLOCK_HEIGHT = 40;

/** What a block not seen before holds while it loads. */
export const UNSEEN_BLOCK_HEIGHT = 128;

/** The frame at `src` reported its body `height` tall. */
export const reported =
  (src: string, height: number) =>
  (heights: BlockHeights): BlockHeights => {
    const shown = Math.max(MIN_BLOCK_HEIGHT, Math.ceil(height));
    return heights.get(src) === shown ? heights : new Map(heights).set(src, shown);
  };

export const heightOf = (heights: BlockHeights, src: string): number =>
  heights.get(src) ?? UNSEEN_BLOCK_HEIGHT;
