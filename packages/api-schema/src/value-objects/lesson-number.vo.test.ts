import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { LessonNumber } from "./lesson-number.vo";

describe("LessonNumber", () => {
  describe("given a whole number from 1", () => {
    it.effect.each([1, 2, 9999])("should decode %s unchanged", (input) =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(LessonNumber);

        // When
        const number = yield* decode(input);

        // Then
        expect(number).toEqual(input);
      }),
    );
  });

  describe("given anything else", () => {
    it.effect.each([0, -1, 1.5, "1", null])("should fail to decode %s", (input) =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(LessonNumber);

        // When
        const error = yield* Effect.flip(decode(input));

        // Then
        expect(error._tag).toEqual("SchemaError");
      }),
    );
  });
});
