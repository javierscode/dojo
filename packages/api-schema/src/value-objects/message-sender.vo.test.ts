import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { MessageSender } from "./message-sender.vo";

describe("MessageSender", () => {
  describe("given a sender", () => {
    it.effect.each(["learner", "app"])("should decode %s", (input) =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(MessageSender);

        // When
        const sender = yield* decode(input);

        // Then
        expect(sender).toEqual(input);
      }),
    );
  });

  describe("given anything else", () => {
    it.effect.each(["tutor", "App", "", null])("should fail to decode %s", (input) =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(MessageSender);

        // When
        const error = yield* Effect.flip(decode(input));

        // Then
        expect(error._tag).toEqual("SchemaError");
      }),
    );
  });
});
