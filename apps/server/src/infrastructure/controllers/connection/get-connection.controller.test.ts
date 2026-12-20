import { describe, expect, it } from "@effect/vitest";
import { Effect, Option, Redacted, Ref } from "effect";
import { Connection } from "../../../domain/entities/connection.entity";
import { ApiKey } from "../../../domain/value-objects/api-key.vo";
import * as InMemoryConnectionRepository from "../../repositories/connection/in-memory-connection.repository";
import { getConnectionController } from "./get-connection.controller";

describe("getConnectionController", () => {
  describe("given no connection was ever saved", () => {
    it.effect("should get nothing in use", () =>
      Effect.gen(function* () {
        // Given
        // the fake starts empty

        // When
        const response = yield* getConnectionController(undefined);

        // Then
        expect(response).toEqual({ status: 200, body: { inUse: null, hasApiKey: false } });
      }).pipe(Effect.provide(InMemoryConnectionRepository.layer)),
    );
  });

  describe("given a valid request", () => {
    it.effect("should get the connection in use", () =>
      Effect.gen(function* () {
        // Given
        const store = yield* InMemoryConnectionRepository.InMemoryConnectionStore;
        yield* Ref.set(
          store.connection,
          new Connection({ inUse: Option.some("claude-code"), apiKey: Option.none() }),
        );

        // When
        const response = yield* getConnectionController(undefined);

        // Then
        expect(response).toEqual({
          status: 200,
          body: { inUse: "claude-code", hasApiKey: false },
        });
      }).pipe(Effect.provide(InMemoryConnectionRepository.layer)),
    );
  });

  describe("given a stored key", () => {
    it.effect("should say a key is stored, without the key", () =>
      Effect.gen(function* () {
        // Given
        const store = yield* InMemoryConnectionRepository.InMemoryConnectionStore;
        yield* Ref.set(
          store.connection,
          new Connection({
            inUse: Option.some("api-key"),
            apiKey: Option.some(Redacted.make(ApiKey.make("sk-ant-good"))),
          }),
        );

        // When
        const response = yield* getConnectionController(undefined);

        // Then
        expect(response).toEqual({ status: 200, body: { inUse: "api-key", hasApiKey: true } });
      }).pipe(Effect.provide(InMemoryConnectionRepository.layer)),
    );
  });

  describe("given the store fails", () => {
    it.effect("should fail to get the connection", () =>
      Effect.gen(function* () {
        // Given
        // the failing fake

        // When
        const response = yield* getConnectionController(undefined);

        // Then
        expect(response).toEqual({ status: 500, body: { _tag: "InternalError" } });
      }).pipe(Effect.provide(InMemoryConnectionRepository.layerFailing)),
    );
  });
});
