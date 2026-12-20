import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { ApiKey } from "./api-key.vo";

describe("ApiKey", () => {
  describe("given a non-empty string", () => {
    it.effect.prop("should decode it unchanged", [Schema.NonEmptyString], ([input]) =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(ApiKey);

        // When
        const key = yield* decode(input);

        // Then
        expect(key).toEqual(input);
      }),
    );
  });

  describe("given an empty string", () => {
    it.effect("should fail to decode it", () =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(ApiKey);

        // When
        const error = yield* Effect.flip(decode(""));

        // Then
        expect(error._tag).toEqual("SchemaError");
      }),
    );
  });
});
