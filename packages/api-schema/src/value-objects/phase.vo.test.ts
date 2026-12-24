import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Phase } from "./phase.vo";

describe("Phase", () => {
  describe("given a phase of the cycle", () => {
    it.effect.each(["planning", "studying", "reviewing", "ready"])("should decode %s", (input) =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(Phase);

        // When
        const phase = yield* decode(input);

        // Then
        expect(phase).toEqual(input);
      }),
    );
  });

  describe("given anything else", () => {
    it.effect.each(["Planning", "done", "", null])("should fail to decode %s", (input) =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(Phase);

        // When
        const error = yield* Effect.flip(decode(input));

        // Then
        expect(error._tag).toEqual("SchemaError");
      }),
    );
  });
});
