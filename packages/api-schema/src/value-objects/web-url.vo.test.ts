import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { WebUrl } from "./web-url.vo";

describe("WebUrl", () => {
  describe("given an http or https URL", () => {
    it.effect.each([
      "https://doc.rust-lang.org/book/",
      "http://example.com",
      "https://matrix.to/#/#rust-embedded:matrix.org",
    ])("should decode %s unchanged", (input) =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(WebUrl);

        // When
        const url = yield* decode(input);

        // Then
        expect(url).toEqual(input);
      }),
    );
  });

  describe("given anything but an http or https URL", () => {
    it.effect.each([
      "file:///etc/passwd",
      "javascript:alert(1)",
      "mailto:someone@example.com",
      "../reference/ownership.md",
      "",
      null,
    ])("should fail to decode %s", (input) =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(WebUrl);

        // When
        const error = yield* Effect.flip(decode(input));

        // Then
        expect(error._tag).toEqual("SchemaError");
      }),
    );
  });
});
