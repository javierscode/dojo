import { describe, expect, it } from "@effect/vitest";
import { Effect, Schema } from "effect";
import { SessionNativeId } from "./session-native-id.vo";

describe("SessionNativeId", () => {
  describe("given the provider's session id", () => {
    it.effect.prop("should decode it unchanged", [Schema.NonEmptyString], ([input]) =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(SessionNativeId);

        // When
        const id = yield* decode(input);

        // Then
        expect(id).toEqual(input);
      }),
    );
  });

  describe("given anything but a non-empty string", () => {
    it.effect.each(["", null, 1])("should fail to decode %s", (input) =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(SessionNativeId);

        // When
        const error = yield* Effect.flip(decode(input));

        // Then
        expect(error._tag).toEqual("SchemaError");
      }),
    );
  });
});
