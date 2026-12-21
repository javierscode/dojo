import { describe, expect, it } from "@effect/vitest";
import { Effect, Schema } from "effect";
import { BlockId } from "./block-id.vo";

describe("BlockId", () => {
  describe("given letters, digits, dashes and underscores", () => {
    it.effect.each(["w1", "f1", "order", "drag-the-borrows", "Quiz_2"])(
      "should decode %s unchanged",
      (input) =>
        Effect.gen(function* () {
          // Given
          const decode = Schema.decodeUnknownEffect(BlockId);

          // When
          const id = yield* decode(input);

          // Then
          expect(id).toEqual(input);
        }),
    );
  });

  describe("given anything else", () => {
    it.effect.each(["", "w 1", "w1=2", "../w1", "w.1", null, 1])(
      "should fail to decode %s",
      (input) =>
        Effect.gen(function* () {
          // Given
          const decode = Schema.decodeUnknownEffect(BlockId);

          // When
          const error = yield* Effect.flip(decode(input));

          // Then
          expect(error._tag).toEqual("SchemaError");
        }),
    );
  });
});
