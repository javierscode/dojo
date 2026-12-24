import { ApiKey } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Effect, type Layer, Redacted } from "effect";
import { ProviderRepository } from "../../../domain/repositories/provider.repository";

export const providerRepositoryConformance = (
  layer: Layer.Layer<ProviderRepository, unknown>,
): void => {
  describe("ProviderRepository", () => {
    describe("given API key credentials", () => {
      it.effect("should check them to one of the connection checks", () =>
        Effect.gen(function* () {
          // Given
          const provider = yield* ProviderRepository;

          // When
          const check = yield* provider.checkConnection({
            method: "api-key",
            apiKey: Redacted.make(ApiKey.make("sk-ant-invalid-0000")),
          });

          // Then
          expect(["passed", "invalid-key", "no-login"]).toContain(check);
        }).pipe(Effect.provide(layer)),
      );
    });

    describe("given Claude Code login credentials", () => {
      it.effect(
        "should check them to found or no login",
        () =>
          Effect.gen(function* () {
            // Given
            const provider = yield* ProviderRepository;

            // When
            const check = yield* provider.checkConnection({ method: "claude-code" });

            // Then
            expect(["passed", "no-login"]).toContain(check);
          }).pipe(Effect.provide(layer)),
        30_000,
      );
    });
  });
};
