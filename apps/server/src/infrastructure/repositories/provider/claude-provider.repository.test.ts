import { ApiKey } from "@dojo/api-schema";
import { afterEach, describe, expect, it, vi } from "@effect/vitest";
import { Effect, Redacted } from "effect";
import { ProviderRepository } from "../../../domain/repositories/provider.repository";
import { layer } from "./claude-provider.repository";
import { providerRepositoryConformance } from "./provider.repository.conformance";

// These call Anthropic and run the Claude CLI, so they run on demand only, with DOJO_LIVE_TESTS=1.
const live = process.env["DOJO_LIVE_TESTS"] === "1";

const unpackaged = layer({ claudeExecutable: undefined });

afterEach(() => {
  vi.unstubAllEnvs();
});

describe.runIf(live)("ClaudeProviderRepository", () => {
  providerRepositoryConformance(unpackaged);

  describe("given an API key Anthropic never issued", () => {
    it.effect("should fail the check as an invalid key", () =>
      Effect.gen(function* () {
        // Given
        const provider = yield* ProviderRepository;

        // When
        const check = yield* provider.checkConnection({
          method: "api-key",
          apiKey: Redacted.make(ApiKey.make("sk-ant-invalid-0000")),
        });

        // Then
        expect(check).toEqual("invalid-key");
      }).pipe(Effect.provide(unpackaged)),
    );
  });

  // Run on a Mac signed in to Claude Code. A key in the environment would otherwise win over the
  // login, so the test plants one the probe has to drop.
  describe("given this Mac's Claude Code login and an API key in the environment", () => {
    it.effect(
      "should find the login",
      () =>
        Effect.gen(function* () {
          // Given
          vi.stubEnv("ANTHROPIC_API_KEY", "sk-ant-invalid-0000");
          vi.stubEnv("ANTHROPIC_AUTH_TOKEN", "invalid-0000");
          const provider = yield* ProviderRepository;

          // When
          const check = yield* provider.checkConnection({ method: "claude-code" });

          // Then
          expect(check).toEqual("passed");
        }).pipe(Effect.provide(unpackaged)),
      30_000,
    );
  });
});
