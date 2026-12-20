import { describe, expect, it } from "@effect/vitest";
import { Effect, type Layer, Option, Redacted } from "effect";
import { Connection } from "../../../domain/entities/connection.entity";
import { ApiKey } from "../../../domain/value-objects/api-key.vo";
import { ConnectionRepository } from "../../../domain/repositories/connection.repository";

export const connectionRepositoryConformance = (
  layer: Layer.Layer<ConnectionRepository, unknown>,
): void => {
  describe("ConnectionRepository", () => {
    describe("given nothing was saved", () => {
      it.effect("should get no connection in use and no key", () =>
        Effect.gen(function* () {
          // Given
          const connections = yield* ConnectionRepository;

          // When
          const connection = yield* connections.get;

          // Then
          expect(observe(connection)).toEqual({ inUse: Option.none(), apiKey: Option.none() });
        }).pipe(Effect.provide(layer)),
      );
    });

    describe("given a saved connection", () => {
      it.effect("should get it back, key included", () =>
        Effect.gen(function* () {
          // Given
          const connections = yield* ConnectionRepository;
          yield* connections.save(
            new Connection({
              inUse: Option.some("api-key"),
              apiKey: Option.some(Redacted.make(ApiKey.make("sk-ant-good"))),
            }),
          );

          // When
          const connection = yield* connections.get;

          // Then
          expect(observe(connection)).toEqual({
            inUse: Option.some("api-key"),
            apiKey: Option.some("sk-ant-good"),
          });
        }).pipe(Effect.provide(layer)),
      );
    });

    describe("given a connection saved over another", () => {
      it.effect("should get the last one", () =>
        Effect.gen(function* () {
          // Given
          const connections = yield* ConnectionRepository;
          yield* connections.save(
            new Connection({
              inUse: Option.some("api-key"),
              apiKey: Option.some(Redacted.make(ApiKey.make("sk-ant-good"))),
            }),
          );
          yield* connections.save(
            new Connection({ inUse: Option.some("claude-code"), apiKey: Option.none() }),
          );

          // When
          const connection = yield* connections.get;

          // Then
          expect(observe(connection)).toEqual({
            inUse: Option.some("claude-code"),
            apiKey: Option.none(),
          });
        }).pipe(Effect.provide(layer)),
      );
    });
  });
};

// toEqual sees nothing inside a Redacted, so the key is compared in clear.
function observe(connection: Connection) {
  return { inUse: connection.inUse, apiKey: Option.map(connection.apiKey, Redacted.value) };
}
