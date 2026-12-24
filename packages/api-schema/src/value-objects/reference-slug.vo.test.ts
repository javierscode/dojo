import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { ReferenceSlug } from "./reference-slug.vo";

describe("ReferenceSlug", () => {
  describe("given a file name without .md, in lowercase letters, digits and dashes", () => {
    it.effect.each(["ownership", "borrowing-rules", "e0382"])(
      "should decode %s unchanged",
      (input) =>
        Effect.gen(function* () {
          // Given
          const decode = Schema.decodeUnknownEffect(ReferenceSlug);

          // When
          const slug = yield* decode(input);

          // Then
          expect(slug).toEqual(input);
        }),
    );
  });

  describe("given anything that could name another file", () => {
    it.effect.each([
      "",
      "../MISSION",
      "reference/ownership",
      "ownership.md",
      "Ownership",
      ".hidden",
      "own ership",
      null,
    ])("should fail to decode %s", (input) =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(ReferenceSlug);

        // When
        const error = yield* Effect.flip(decode(input));

        // Then
        expect(error._tag).toEqual("SchemaError");
      }),
    );
  });
});
