import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Effort } from "./effort.vo";

describe("Effort", () => {
  describe("given a level the SDK accepts", () => {
    it.effect.each(["low", "medium", "high", "xhigh", "max"])("should decode %s", (input) =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(Effort);

        // When
        const effort = yield* decode(input);

        // Then
        expect(effort).toEqual(input);
      }),
    );
  });

  describe("given anything else", () => {
    it.effect.each(["default", "High", "", null, 2])("should fail to decode %s", (input) =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(Effort);

        // When
        const error = yield* Effect.flip(decode(input));

        // Then
        expect(error._tag).toEqual("SchemaError");
      }),
    );
  });
});
