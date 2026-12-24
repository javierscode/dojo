import { describe, expect, it } from "vitest";
import { heightOf, initialBlockHeights, reported } from "./block-heights.state";

const ORDER = "dojo-block://0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f/1/order";

const STACK = "dojo-block://0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f/1/stack";

describe("BlockHeights", () => {
  describe("given a block that reports its height", () => {
    it("should remember it, rounded up, beside the others", () => {
      // Given
      const heights = new Map([[STACK, 128]]);

      // When
      const next = reported(ORDER, 189.2)(heights);

      // Then
      expect(next).toEqual(
        new Map([
          [STACK, 128],
          [ORDER, 190],
        ]),
      );
    });
  });

  describe("given a block that reports less than the minimum", () => {
    it("should remember the minimum", () => {
      // When
      const next = reported(ORDER, 12)(initialBlockHeights);

      // Then
      expect(next).toEqual(new Map([[ORDER, 40]]));
    });
  });

  describe("given a block that reports the height it had", () => {
    it("should skip changing the heights", () => {
      // Given
      const heights = new Map([[ORDER, 190]]);

      // When
      const next = reported(ORDER, 190)(heights);

      // Then
      expect(next).toBe(heights);
    });
  });

  describe("given a block never seen", () => {
    it("should hold the height of an unseen block", () => {
      // When
      const height = heightOf(initialBlockHeights, ORDER);

      // Then
      expect(height).toEqual(128);
    });
  });
});
