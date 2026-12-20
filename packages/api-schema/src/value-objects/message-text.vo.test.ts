import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { MessageText } from "./message-text.vo";

describe("MessageText", () => {
  describe("given text with something visible", () => {
    it.effect.each(["Para un ESP32", "a\nb", "  sangría  "])("should decode %j as typed", (input) =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(MessageText);

        // When
        const text = yield* decode(input);

        // Then
        expect(text).toEqual(input);
      }),
    );
  });

  describe("given text with nothing visible", () => {
    it.effect.each(["", "   ", "\n\n"])("should fail to decode %j", (input) =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(MessageText);

        // When
        const error = yield* Effect.flip(decode(input));

        // Then
        expect(error._tag).toEqual("SchemaError");
      }),
    );
  });
});
