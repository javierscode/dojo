import Anthropic, { AuthenticationError } from "@anthropic-ai/sdk";
import type { ApiKey } from "@dojo/api-schema";
import { Effect, Layer, Redacted } from "effect";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { ProviderRepository } from "../../../domain/repositories/provider.repository";
import type { ConnectionCheck } from "../../../domain/value-objects/connection-check.vo";

export const layer = Layer.succeed(
  ProviderRepository,
  ProviderRepository.of({
    checkConnection: (credentials) =>
      credentials.method === "api-key"
        ? checkApiKey(credentials.apiKey)
        : Effect.fail(
            new InfrastructureException({
              cause: new Error("Checking the Claude Code login is not supported yet."),
            }),
          ),
  }),
);

// models.list() is free and answers 401 to a key Anthropic does not accept. The renderer retries
// a failed call itself, so the SDK does not, and it gives up before the renderer's 10 s timeout.
const checkApiKey = (apiKey: Redacted.Redacted<ApiKey>) =>
  Effect.tryPromise({
    try: async (signal): Promise<ConnectionCheck> => {
      const client = new Anthropic({
        apiKey: Redacted.value(apiKey),
        maxRetries: 0,
        timeout: 8_000,
      });
      try {
        await client.models.list({ limit: 1 }, { signal });
        return "passed";
      } catch (error) {
        if (error instanceof AuthenticationError) return "invalid-key";
        throw error;
      }
    },
    catch: (cause) => new InfrastructureException({ cause }),
  });
