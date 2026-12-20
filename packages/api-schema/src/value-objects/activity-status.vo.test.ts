import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { ActivityStatus } from "./activity-status.vo";

describe("ActivityStatus", () => {
  describe("given a tool's status", () => {
    it.effect.each(["running", "done", "failed"])("should decode %s", (input) =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(ActivityStatus);

        // When
        const status = yield* decode(input);

        // Then
        expect(status).toEqual(input);
      }),
    );
  });

  describe("given anything else", () => {
    it.effect.each(["error", "Running", "", null])("should fail to decode %s", (input) =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(ActivityStatus);

        // When
        const error = yield* Effect.flip(decode(input));

        // Then
        expect(error._tag).toEqual("SchemaError");
      }),
    );
  });
});
