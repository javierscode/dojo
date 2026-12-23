import { ApiKey } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Effect, Layer, Option, Redacted, Ref } from "effect";
import { Connection } from "../../../domain/entities/connection.entity";
import type { Credentials } from "../../../domain/value-objects/credentials.vo";
import * as InMemoryConnectionRepository from "../../repositories/connection/in-memory-connection.repository";
import * as InMemoryProviderRepository from "../../repositories/provider/in-memory-provider.repository";
import { useConnectionController } from "./use-connection.controller";

describe("useConnectionController", () => {
  describe("given a valid request", () => {
    it.effect("should re-check the stored key and put it in use", () =>
      Effect.gen(function* () {
        // Given
        const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore;
        yield* Ref.set(
          connections.connection,
          new Connection({
            inUse: Option.some("claude-code"),
            apiKey: Option.some(Redacted.make(ApiKey.make("sk-ant-good"))),
          }),
        );
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
        yield* Ref.set(provider.answers["api-key"], "passed");

        // When
        const response = yield* useConnectionController({ method: "api-key" });

        // Then
        expect(response).toEqual({ status: 200, body: { inUse: "api-key", hasApiKey: true } });
        expect(yield* sideEffects()).toEqual({
          connection: { inUse: Option.some("api-key"), apiKey: Option.some("sk-ant-good") },
          checks: [{ method: "api-key", apiKey: "sk-ant-good" }],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given no stored key", () => {
    it.effect("should fail to use the API key, without checking anything", () =>
      Effect.gen(function* () {
        // Given
        const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore;
        yield* Ref.set(
          connections.connection,
          new Connection({ inUse: Option.some("claude-code"), apiKey: Option.none() }),
        );

        // When
        const response = yield* useConnectionController({ method: "api-key" });

        // Then
        expect(response).toEqual({ status: 422, body: { _tag: "NoApiKey" } });
        expect(yield* sideEffects()).toEqual({
          connection: { inUse: Option.some("claude-code"), apiKey: Option.none() },
          checks: [],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a stored key Anthropic now rejects", () => {
    it.effect("should fail to use the API key, changing nothing", () =>
      Effect.gen(function* () {
        // Given
        const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore;
        yield* Ref.set(
          connections.connection,
          new Connection({
            inUse: Option.some("claude-code"),
            apiKey: Option.some(Redacted.make(ApiKey.make("sk-ant-revoked"))),
          }),
        );
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
        yield* Ref.set(provider.answers["api-key"], "invalid-key");

        // When
        const response = yield* useConnectionController({ method: "api-key" });

        // Then
        expect(response).toEqual({ status: 422, body: { _tag: "InvalidApiKey" } });
        expect(yield* sideEffects()).toEqual({
          connection: { inUse: Option.some("claude-code"), apiKey: Option.some("sk-ant-revoked") },
          checks: [{ method: "api-key", apiKey: "sk-ant-revoked" }],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given the Claude Code login, whose check the client already ran", () => {
    it.effect("should put it in use without checking it again, keeping the key", () =>
      Effect.gen(function* () {
        // Given
        const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore;
        yield* Ref.set(
          connections.connection,
          new Connection({
            inUse: Option.some("api-key"),
            apiKey: Option.some(Redacted.make(ApiKey.make("sk-ant-good"))),
          }),
        );

        // When
        const response = yield* useConnectionController({ method: "claude-code" });

        // Then
        expect(response).toEqual({ status: 200, body: { inUse: "claude-code", hasApiKey: true } });
        expect(yield* sideEffects()).toEqual({
          connection: { inUse: Option.some("claude-code"), apiKey: Option.some("sk-ant-good") },
          checks: [],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given the Claude Code login and a stored connection that cannot be read", () => {
    it.effect("should put the login in use over it", () =>
      Effect.gen(function* () {
        // Given
        // the stored connection fails every read

        // When
        const response = yield* useConnectionController({ method: "claude-code" });

        // Then
        expect(response).toEqual({ status: 200, body: { inUse: "claude-code", hasApiKey: false } });
        expect(yield* sideEffects()).toEqual({
          connection: { inUse: Option.some("claude-code"), apiKey: Option.none() },
          checks: [],
        });
      }).pipe(Effect.provide(unreadableFakes())),
    );
  });

  describe("given the API key and a stored connection that cannot be read", () => {
    it.effect("should fail to use the API key, changing nothing", () =>
      Effect.gen(function* () {
        // Given
        // the stored connection fails every read

        // When
        const response = yield* useConnectionController({ method: "api-key" });

        // Then
        expect(response).toEqual({ status: 500, body: { _tag: "InternalError" } });
        expect(yield* sideEffects()).toEqual({
          connection: { inUse: Option.none(), apiKey: Option.none() },
          checks: [],
        });
      }).pipe(Effect.provide(unreadableFakes())),
    );
  });

  describe("given a method Dojo does not offer", () => {
    it.effect("should fail to use it", () =>
      Effect.gen(function* () {
        // Given
        // the fakes start empty

        // When
        const response = yield* useConnectionController({ method: "claude-ai" });

        // Then
        expect(response).toEqual({ status: 400, body: { _tag: "InvalidRequest" } });
        expect(yield* sideEffects()).toEqual({
          connection: { inUse: Option.none(), apiKey: Option.none() },
          checks: [],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given Anthropic cannot be reached", () => {
    it.effect("should fail to use the API key", () =>
      Effect.gen(function* () {
        // Given
        const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore;
        yield* Ref.set(
          connections.connection,
          new Connection({
            inUse: Option.none(),
            apiKey: Option.some(Redacted.make(ApiKey.make("sk-ant-good"))),
          }),
        );

        // When
        const response = yield* useConnectionController({ method: "api-key" });

        // Then
        expect(response).toEqual({ status: 500, body: { _tag: "InternalError" } });
      }).pipe(
        Effect.provide(
          Layer.mergeAll(
            InMemoryConnectionRepository.layer,
            InMemoryProviderRepository.layerFailing,
          ),
        ),
      ),
    );
  });
});

function fakes() {
  return Layer.mergeAll(InMemoryConnectionRepository.layer, InMemoryProviderRepository.layer);
}

function unreadableFakes() {
  return Layer.mergeAll(
    InMemoryConnectionRepository.layerUnreadable,
    InMemoryProviderRepository.layer,
  );
}

// toEqual sees nothing inside a Redacted, so keys are compared in clear.
const sideEffects = Effect.fn(function* () {
  const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore;
  const connection = yield* Ref.get(connections.connection);
  const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
  return {
    connection: { inUse: connection.inUse, apiKey: Option.map(connection.apiKey, Redacted.value) },
    checks: (yield* Ref.get(provider.checks)).map(observeCredentials),
  };
});

function observeCredentials(credentials: Credentials) {
  return credentials.method === "api-key"
    ? { method: credentials.method, apiKey: Redacted.value(credentials.apiKey) }
    : credentials;
}
