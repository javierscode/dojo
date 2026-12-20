import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { ModelId } from "./model-id.vo";

describe("ModelId", () => {
  describe("given a model id", () => {
    it.effect.prop("should decode it unchanged", [Schema.NonEmptyString], ([input]) =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(ModelId);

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
        const decode = Schema.decodeUnknownEffect(ModelId);

        // When
        const error = yield* Effect.flip(decode(input));

        // Then
        expect(error._tag).toEqual("SchemaError");
      }),
    );
  });
});
