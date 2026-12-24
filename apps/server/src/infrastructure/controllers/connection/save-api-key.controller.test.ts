import { describe, expect, it } from "@effect/vitest";
import { Effect, Layer, Option, Redacted, Ref } from "effect";
import { Connection } from "../../../domain/entities/connection.entity";
import type { Credentials } from "../../../domain/value-objects/credentials.vo";
import * as InMemoryConnectionRepository from "../../repositories/connection/in-memory-connection.repository";
import * as InMemoryProviderRepository from "../../repositories/provider/in-memory-provider.repository";
import { saveApiKeyController } from "./save-api-key.controller";

describe("saveApiKeyController", () => {
  describe("given a valid request", () => {
    it.effect("should save the key and put it in use", () =>
      Effect.gen(function* () {
        // Given
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
        yield* Ref.set(provider.answers["api-key"], "passed");

        // When
        const response = yield* saveApiKeyController({ key: "sk-ant-good" });

        // Then
        expect(response).toEqual({ status: 200, body: { inUse: "api-key", hasApiKey: true } });
        expect(yield* sideEffects()).toEqual({
          connection: { inUse: Option.some("api-key"), apiKey: Option.some("sk-ant-good") },
          checks: [{ method: "api-key", apiKey: "sk-ant-good" }],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given the Claude Code login in use", () => {
    it.effect("should switch to the key", () =>
      Effect.gen(function* () {
        // Given
        const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore;
        yield* Ref.set(
          connections.connection,
          new Connection({ inUse: Option.some("claude-code"), apiKey: Option.none() }),
        );
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
        yield* Ref.set(provider.answers["api-key"], "passed");

        // When
        const response = yield* saveApiKeyController({ key: "sk-ant-good" });

        // Then
        expect(response).toEqual({ status: 200, body: { inUse: "api-key", hasApiKey: true } });
        expect(yield* storedConnection()).toEqual({
          inUse: Option.some("api-key"),
          apiKey: Option.some("sk-ant-good"),
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a stored connection that cannot be read", () => {
    it.effect("should save the key over it and put it in use", () =>
      Effect.gen(function* () {
        // Given
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
        yield* Ref.set(provider.answers["api-key"], "passed");

        // When
        const response = yield* saveApiKeyController({ key: "sk-ant-good" });

        // Then
        expect(response).toEqual({ status: 200, body: { inUse: "api-key", hasApiKey: true } });
        expect(yield* sideEffects()).toEqual({
          connection: { inUse: Option.some("api-key"), apiKey: Option.some("sk-ant-good") },
          checks: [{ method: "api-key", apiKey: "sk-ant-good" }],
        });
      }).pipe(
        Effect.provide(
          Layer.mergeAll(
            InMemoryConnectionRepository.layerUnreadable,
            InMemoryProviderRepository.layer,
          ),
        ),
      ),
    );
  });

  describe("given a key Anthropic rejects", () => {
    it.effect("should fail to save it, changing nothing", () =>
      Effect.gen(function* () {
        // Given
        const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore;
        yield* Ref.set(
          connections.connection,
          new Connection({ inUse: Option.some("claude-code"), apiKey: Option.none() }),
        );
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
        yield* Ref.set(provider.answers["api-key"], "invalid-key");

        // When
        const response = yield* saveApiKeyController({ key: "sk-ant-bad" });

        // Then
        expect(response).toEqual({ status: 422, body: { _tag: "InvalidApiKey" } });
        expect(yield* sideEffects()).toEqual({
          connection: { inUse: Option.some("claude-code"), apiKey: Option.none() },
          checks: [{ method: "api-key", apiKey: "sk-ant-bad" }],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given an empty key", () => {
    it.effect("should fail to save it, without checking it", () =>
      Effect.gen(function* () {
        // Given
        // the fakes start empty

        // When
        const response = yield* saveApiKeyController({ key: "" });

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
    it.effect("should fail to save the key", () =>
      Effect.gen(function* () {
        // Given
        // the failing provider

        // When
        const response = yield* saveApiKeyController({ key: "sk-ant-good" });

        // Then
        expect(response).toEqual({ status: 500, body: { _tag: "InternalError" } });
        expect(yield* storedConnection()).toEqual({ inUse: Option.none(), apiKey: Option.none() });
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

// toEqual sees nothing inside a Redacted, so keys are compared in clear.
const sideEffects = Effect.fn(function* () {
  const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
  return {
    connection: yield* storedConnection(),
    checks: (yield* Ref.get(provider.checks)).map(observeCredentials),
  };
});

const storedConnection = Effect.fn(function* () {
  const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore;
  const connection = yield* Ref.get(connections.connection);
  return { inUse: connection.inUse, apiKey: Option.map(connection.apiKey, Redacted.value) };
});

function observeCredentials(credentials: Credentials) {
  return credentials.method === "api-key"
    ? { method: credentials.method, apiKey: Redacted.value(credentials.apiKey) }
    : credentials;
}
