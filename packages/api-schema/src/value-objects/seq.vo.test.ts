import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Seq } from "./seq.vo";

describe("Seq", () => {
  describe("given a whole number from 0 up", () => {
    it.effect.prop(
      "should decode it",
      [Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 1_000_000 }))],
      ([input]) =>
        Effect.gen(function* () {
          // Given
          const decode = Schema.decodeUnknownEffect(Seq);

          // When
          const seq = yield* decode(input);

          // Then
          expect(seq).toEqual(input);
        }),
    );
  });

  describe("given a negative or fractional number", () => {
    it.effect.each([-1, 1.5, Number.NaN])("should fail to decode %s", (input) =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(Seq);

        // When
        const error = yield* Effect.flip(decode(input));

        // Then
        expect(error._tag).toEqual("SchemaError");
      }),
    );
  });
});
