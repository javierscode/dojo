import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { ConnectionMethod } from "./connection-method.vo";

describe("ConnectionMethod", () => {
  describe("given a method Dojo offers", () => {
    it.effect.each(["claude-code", "api-key"])("should decode %s", (input) =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(ConnectionMethod);

        // When
        const method = yield* decode(input);

        // Then
        expect(method).toEqual(input);
      }),
    );
  });

  describe("given anything else", () => {
    it.effect.each(["claude-ai", "API key", "", null, 1])("should fail to decode %s", (input) =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(ConnectionMethod);

        // When
        const error = yield* Effect.flip(decode(input));

        // Then
        expect(error._tag).toEqual("SchemaError");
      }),
    );
  });
});
