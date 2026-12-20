import { ApiKey } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Effect, Redacted } from "effect";
import { ProviderRepository } from "../../../domain/repositories/provider.repository";
import { layer } from "./claude-provider.repository";
import { providerRepositoryConformance } from "./provider.repository.conformance";

// These call Anthropic, so they run on demand only, with DOJO_LIVE_TESTS=1.
const live = process.env["DOJO_LIVE_TESTS"] === "1";

describe.runIf(live)("ClaudeProviderRepository", () => {
  providerRepositoryConformance(layer);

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
      }).pipe(Effect.provide(layer)),
    );
  });
});
