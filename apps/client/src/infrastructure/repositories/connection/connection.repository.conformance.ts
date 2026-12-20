import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import type * as Layer from "effect/Layer";
import { Connection } from "../../../domain/entities/connection.entity";
import { ConnectionRepository } from "../../../domain/repositories/connection.repository";

export const connectionRepositoryConformance = (
  given: (connection: Connection) => Layer.Layer<ConnectionRepository>,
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
        }).pipe(Effect.provide(given(new Connection({ inUse: null, hasApiKey: false })))),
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
        }).pipe(Effect.provide(given(new Connection({ inUse: "api-key", hasApiKey: true })))),
      );
    });
  });
};
