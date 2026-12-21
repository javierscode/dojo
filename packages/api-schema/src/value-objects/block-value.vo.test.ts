import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { BlockValue } from "./block-value.vo";

// 65,536 bytes once serialised: the string's characters and its two quotes.
const AT_CAP = "x".repeat(64 * 1024 - 2);

describe("BlockValue", () => {
  describe("given a JSON value up to 64 KiB once serialised", () => {
    it.effect.each([
      { name: "an array", input: [3, 1, 0, 2] },
      { name: "an object", input: { step: 2, open: [true, false] } },
      { name: "null", input: null },
      { name: "text beyond ASCII", input: "ñ" },
      { name: "a string of exactly 64 KiB", input: AT_CAP },
    ])("should decode $name unchanged", ({ input }) =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(BlockValue);

        // When
        const value = yield* decode(input);

        // Then
        expect(value).toEqual(input);
      }),
    );
  });

  describe("given anything else", () => {
    it.effect.each([
      { name: "a string one byte over 64 KiB", input: `${AT_CAP}x` },
      { name: "text over 64 KiB in UTF-8, though not in characters", input: "ñ".repeat(33 * 1024) },
      { name: "undefined", input: undefined },
      { name: "a function", input: () => 1 },
      { name: "a number that isn't finite", input: Number.NaN },
    ])("should fail to decode $name", ({ input }) =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(BlockValue);

        // When
        const error = yield* Effect.flip(decode(input));

        // Then
        expect(error._tag).toEqual("SchemaError");
      }),
    );
  });
});
