import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { DojoTopic } from "./dojo-topic.vo";

describe("DojoTopic", () => {
  describe("given a topic as the learner typed it", () => {
    it.effect.each(["Rust para firmware", "pan de masa madre", "a"])(
      "should decode %s unchanged",
      (input) =>
        Effect.gen(function* () {
          // Given
          const decode = Schema.decodeUnknownEffect(DojoTopic);

          // When
          const topic = yield* decode(input);

          // Then
          expect(topic).toEqual(input);
        }),
    );
  });

  describe("given a topic with blank space around it", () => {
    it.effect("should decode it without the blank space", () =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(DojoTopic);

        // When
        const topic = yield* decode("  Rust\n");

        // Then
        expect(topic).toEqual("Rust");
      }),
    );
  });

  describe("given no topic", () => {
    it.effect.each(["", "   ", "\n\t", null, 1])("should fail to decode %s", (input) =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(DojoTopic);

        // When
        const error = yield* Effect.flip(decode(input));

        // Then
        expect(error._tag).toEqual("SchemaError");
      }),
    );
  });
});
