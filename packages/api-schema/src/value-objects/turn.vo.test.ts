import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Turn } from "./turn.vo";

describe("Turn", () => {
  describe("given whose turn it is", () => {
    it.effect.each(["tutor", "learner"])("should decode %s", (input) =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(Turn);

        // When
        const turn = yield* decode(input);

        // Then
        expect(turn).toEqual(input);
      }),
    );
  });

  describe("given anything else", () => {
    it.effect.each(["agent", "you", "", null])("should fail to decode %s", (input) =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(Turn);

        // When
        const error = yield* Effect.flip(decode(input));

        // Then
        expect(error._tag).toEqual("SchemaError");
      }),
    );
  });
});
