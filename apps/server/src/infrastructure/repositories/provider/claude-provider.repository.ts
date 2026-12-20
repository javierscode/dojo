import { query, type SDKUserMessage } from "@anthropic-ai/claude-agent-sdk";
import Anthropic, { AuthenticationError } from "@anthropic-ai/sdk";
import type { ApiKey } from "@dojo/api-schema";
import { Effect, Layer, Redacted } from "effect";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { ProviderRepository } from "../../../domain/repositories/provider.repository";
import type { ConnectionCheck } from "../../../domain/value-objects/connection-check.vo";

/**
 * Claude through Anthropic's API and the Claude Agent SDK.
 *
 * The SDK's terms ask third-party products not to offer the claude.ai login without Anthropic's
 * approval. Dojo is personal and not distributed, so it keeps the Claude Code login.
 *
 * `claudeExecutable` is the Claude CLI's path, or undefined to let the SDK find it.
 */
export const layer = (options: { claudeExecutable: string | undefined }) =>
  Layer.succeed(
    ProviderRepository,
    ProviderRepository.of({
      checkConnection: (credentials) =>
        credentials.method === "api-key"
          ? checkApiKey(credentials.apiKey)
          : checkClaudeCodeLogin(options.claudeExecutable),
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

// The probe session only reads the account the CLI starts with: its prompt never yields, so no
// turn starts and nothing is billed. It ignores the learner's settings and any key in the
// environment, which would otherwise win over the login.
const checkClaudeCodeLogin = (claudeExecutable: string | undefined) =>
  Effect.acquireUseRelease(
    Effect.try({
      try: () =>
        query({
          prompt: silentPrompt(),
          options: {
            settingSources: [],
            env: withoutAnthropicCredentials(process.env),
            persistSession: false,
            ...(claudeExecutable === undefined
              ? {}
              : { pathToClaudeCodeExecutable: claudeExecutable }),
          },
        }),
      catch: (cause) => new InfrastructureException({ cause }),
    }),
    (probe) =>
      Effect.tryPromise({
        try: () => probe.initializationResult(),
        catch: (cause) => new InfrastructureException({ cause }),
      }),
    (probe) => Effect.sync(() => probe.close()),
  ).pipe(
    Effect.map(({ account }): ConnectionCheck =>
      account.tokenSource === "none" ? "no-login" : "passed",
    ),
    Effect.timeoutOrElse({
      duration: "20 seconds",
      orElse: () =>
        Effect.fail(
          new InfrastructureException({
            cause: new Error("The Claude Code probe did not start within 20 s."),
          }),
        ),
    }),
  );

function silentPrompt(): AsyncIterable<SDKUserMessage> {
  return {
    [Symbol.asyncIterator]: () => ({
      next: () => new Promise<IteratorResult<SDKUserMessage>>(() => {}),
      return: async () => ({ done: true, value: undefined }),
    }),
  };
}

function withoutAnthropicCredentials(env: NodeJS.ProcessEnv): Record<string, string | undefined> {
  const { ANTHROPIC_API_KEY: _key, ANTHROPIC_AUTH_TOKEN: _token, ...rest } = env;
  return rest;
}
