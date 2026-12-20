import { ApiKey } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Effect, Option, Redacted } from "effect";
import { Connection } from "./connection.entity";

describe("Connection", () => {
  describe("given a key whose check passed", () => {
    it.effect("should put the key in use", () =>
      Effect.gen(function* () {
        // Given
        const connection = new Connection({
          inUse: Option.some("claude-code"),
          apiKey: Option.none(),
        });

        // When
        const next = yield* connection.putApiKeyInUse(key("sk-ant-good"), "passed");

        // Then
        expect({ inUse: next.inUse, apiKey: Option.map(next.apiKey, Redacted.value) }).toEqual({
          inUse: Option.some("api-key"),
          apiKey: Option.some("sk-ant-good"),
        });
      }),
    );
  });

  describe("given a key Anthropic rejected", () => {
    it.effect("should fail to put the key in use", () =>
      Effect.gen(function* () {
        // Given
        const connection = new Connection({
          inUse: Option.some("claude-code"),
          apiKey: Option.none(),
        });

        // When
        const error = yield* Effect.flip(
          connection.putApiKeyInUse(key("sk-ant-bad"), "invalid-key"),
        );

        // Then
        expect(error._tag).toEqual("InvalidApiKeyException");
      }),
    );
  });
});

function key(value: string) {
  return Redacted.make(ApiKey.make(value));
}
