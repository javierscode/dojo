import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { DojoFile } from "./dojo-file.vo";

describe("DojoFile", () => {
  describe("given a file with a view", () => {
    it.effect.each(["mission", "resources", "learning-records", "references"])(
      "should decode %s",
      (input) =>
        Effect.gen(function* () {
          // Given
          const decode = Schema.decodeUnknownEffect(DojoFile);

          // When
          const file = yield* decode(input);

          // Then
          expect(file).toEqual(input);
        }),
    );
  });

  describe("given anything else", () => {
    it.effect.each(["notes", "lessons", "MISSION.md", "", null])(
      "should fail to decode %s",
      (input) =>
        Effect.gen(function* () {
          // Given
          const decode = Schema.decodeUnknownEffect(DojoFile);

          // When
          const error = yield* Effect.flip(decode(input));

          // Then
          expect(error._tag).toEqual("SchemaError");
        }),
    );
  });
});
