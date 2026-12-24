import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { SessionId } from "./session-id.vo";

describe("SessionId", () => {
  describe("given a UUID", () => {
    it.effect("should decode it unchanged", () =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(SessionId);

        // When
        const id = yield* decode("5d1b8e2a-9c4f-4a7b-8e3d-2f6a1c0b9d8e");

        // Then
        expect(id).toEqual("5d1b8e2a-9c4f-4a7b-8e3d-2f6a1c0b9d8e");
      }),
    );
  });

  describe("given anything but a UUID", () => {
    it.effect.each(["", "session-1", "../../etc/passwd", null, 1])(
      "should fail to decode %s",
      (input) =>
        Effect.gen(function* () {
          // Given
          const decode = Schema.decodeUnknownEffect(SessionId);

          // When
          const error = yield* Effect.flip(decode(input));

          // Then
          expect(error._tag).toEqual("SchemaError");
        }),
    );
  });
});
