import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { QueuedMessageId } from "./queued-message-id.vo";

describe("QueuedMessageId", () => {
  describe("given a UUID", () => {
    it.effect.each([
      "0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f",
      "A1B2C3D4-0000-4000-8000-000000000000",
    ])("should decode %s unchanged", (input) =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(QueuedMessageId);

        // When
        const id = yield* decode(input);

        // Then
        expect(id).toEqual(input);
      }),
    );
  });

  describe("given anything but a UUID", () => {
    it.effect.each(["", "rust", "../other", "0f8c2a6e-6a3b-4c1d-9e2f", null, 1])(
      "should fail to decode %s",
      (input) =>
        Effect.gen(function* () {
          // Given
          const decode = Schema.decodeUnknownEffect(QueuedMessageId);

          // When
          const error = yield* Effect.flip(decode(input));

          // Then
          expect(error._tag).toEqual("SchemaError");
        }),
    );
  });
});
