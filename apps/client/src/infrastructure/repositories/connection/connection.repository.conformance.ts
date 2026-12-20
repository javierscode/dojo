import { ApiKey } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import type * as Layer from "effect/Layer";
import { Connection } from "../../../domain/entities/connection.entity";
import { ConnectionRepository } from "../../../domain/repositories/connection.repository";

/** What main holds: its connection, and the keys Anthropic accepts. */
export type MainState = {
  connection: Connection;
  workingApiKeys: ReadonlyArray<string>;
};

export const connectionRepositoryConformance = (
  given: (main: MainState) => Layer.Layer<ConnectionRepository>,
): void => {
  describe("ConnectionRepository", () => {
    describe("given nothing in use", () => {
      it.effect("should get no connection in use", () =>
        Effect.gen(function* () {
          // Given
          const connections = yield* ConnectionRepository;

          // When
          const connection = yield* connections.get;

          // Then
          expect(connection).toEqual(new Connection({ inUse: null, hasApiKey: false }));
        }).pipe(Effect.provide(given(main({ inUse: null, hasApiKey: false })))),
      );
    });

    describe("given an API key in use", () => {
      it.effect("should get the API key as the connection in use", () =>
        Effect.gen(function* () {
          // Given
          const connections = yield* ConnectionRepository;

          // When
          const connection = yield* connections.get;

          // Then
          expect(connection).toEqual(new Connection({ inUse: "api-key", hasApiKey: true }));
        }).pipe(Effect.provide(given(main({ inUse: "api-key", hasApiKey: true })))),
      );
    });

    describe("given a key Anthropic accepts", () => {
      it.effect("should save it and put it in use", () =>
        Effect.gen(function* () {
          // Given
          const connections = yield* ConnectionRepository;

          // When
          const saved = yield* connections.saveApiKey({ key: ApiKey.make("sk-ant-good") });

          // Then
          expect({ saved, after: yield* connections.get }).toEqual({
            saved: new Connection({ inUse: "api-key", hasApiKey: true }),
            after: new Connection({ inUse: "api-key", hasApiKey: true }),
          });
        }).pipe(
          Effect.provide(given(main({ inUse: "claude-code", hasApiKey: false }, ["sk-ant-good"]))),
        ),
      );
    });

    describe("given a key Anthropic rejects", () => {
      it.effect("should fail to save it, changing nothing", () =>
        Effect.gen(function* () {
          // Given
          const connections = yield* ConnectionRepository;

          // When
          const error = yield* Effect.flip(
            connections.saveApiKey({ key: ApiKey.make("sk-ant-bad") }),
          );

          // Then
          expect({ error: error._tag, after: yield* connections.get }).toEqual({
            error: "InvalidApiKeyException",
            after: new Connection({ inUse: "claude-code", hasApiKey: false }),
          });
        }).pipe(
          Effect.provide(given(main({ inUse: "claude-code", hasApiKey: false }, ["sk-ant-good"]))),
        ),
      );
    });

    describe("given a stored key", () => {
      it.effect("should put the API key in use", () =>
        Effect.gen(function* () {
          // Given
          const connections = yield* ConnectionRepository;

          // When
          const applied = yield* connections.apply("api-key");

          // Then
          expect({ applied, after: yield* connections.get }).toEqual({
            applied: new Connection({ inUse: "api-key", hasApiKey: true }),
            after: new Connection({ inUse: "api-key", hasApiKey: true }),
          });
        }).pipe(Effect.provide(given(main({ inUse: "claude-code", hasApiKey: true })))),
      );
    });

    describe("given no stored key", () => {
      it.effect("should fail to put the API key in use", () =>
        Effect.gen(function* () {
          // Given
          const connections = yield* ConnectionRepository;

          // When
          const error = yield* Effect.flip(connections.apply("api-key"));

          // Then
          expect({ error: error._tag, after: yield* connections.get }).toEqual({
            error: "NoApiKeyException",
            after: new Connection({ inUse: "claude-code", hasApiKey: false }),
          });
        }).pipe(Effect.provide(given(main({ inUse: "claude-code", hasApiKey: false })))),
      );
    });
  });
};

function main(
  connection: ConstructorParameters<typeof Connection>[0],
  workingApiKeys: ReadonlyArray<string> = [],
): MainState {
  return { connection: new Connection(connection), workingApiKeys };
}
