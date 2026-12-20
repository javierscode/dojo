import { ApiKey, ModelId } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import type * as Layer from "effect/Layer";
import { Connection } from "../../../domain/entities/connection.entity";
import { Model } from "../../../domain/entities/model.entity";
import { ConnectionRepository } from "../../../domain/repositories/connection.repository";

/** What main holds: its connection, the keys Anthropic accepts, this Mac's Claude Code login, and the models Claude offers. */
export type MainState = {
  connection: Connection;
  workingApiKeys: ReadonlyArray<string>;
  claudeCodeLogin: boolean;
  models: ReadonlyArray<Model>;
};

const HAIKU = new Model({
  id: ModelId.make("haiku"),
  name: "Haiku 5.5",
  description: "Fastest",
  efforts: [],
});

export const connectionRepositoryConformance = (
  given: (main: MainState) => Layer.Layer<ConnectionRepository>,
): void => {
  describe("ConnectionRepository", () => {
    describe("given the models Claude offers", () => {
      it.effect("should list them in Claude's order", () =>
        Effect.gen(function* () {
          // Given
          const connections = yield* ConnectionRepository;

          // When
          const models = yield* connections.listModels;

          // Then
          expect(models).toEqual([HAIKU]);
        }).pipe(
          Effect.provide(
            given(main({ inUse: "claude-code", hasApiKey: false }, { models: [HAIKU] })),
          ),
        ),
      );
    });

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

    describe("given a Claude Code login on this Mac", () => {
      it.effect("should find it, changing nothing", () =>
        Effect.gen(function* () {
          // Given
          const connections = yield* ConnectionRepository;

          // When
          const found = yield* connections.checkClaudeCodeLogin;

          // Then
          expect({ found, after: yield* connections.get }).toEqual({
            found: true,
            after: new Connection({ inUse: "api-key", hasApiKey: true }),
          });
        }).pipe(
          Effect.provide(
            given(main({ inUse: "api-key", hasApiKey: true }, { claudeCodeLogin: true })),
          ),
        ),
      );
    });

    describe("given no Claude Code login on this Mac", () => {
      it.effect("should find none, changing nothing", () =>
        Effect.gen(function* () {
          // Given
          const connections = yield* ConnectionRepository;

          // When
          const found = yield* connections.checkClaudeCodeLogin;

          // Then
          expect({ found, after: yield* connections.get }).toEqual({
            found: false,
            after: new Connection({ inUse: "api-key", hasApiKey: true }),
          });
        }).pipe(
          Effect.provide(
            given(main({ inUse: "api-key", hasApiKey: true }, { claudeCodeLogin: false })),
          ),
        ),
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
          Effect.provide(
            given(
              main({ inUse: "claude-code", hasApiKey: false }, { workingApiKeys: ["sk-ant-good"] }),
            ),
          ),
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
          Effect.provide(
            given(
              main({ inUse: "claude-code", hasApiKey: false }, { workingApiKeys: ["sk-ant-good"] }),
            ),
          ),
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
  {
    workingApiKeys = [],
    claudeCodeLogin = false,
    models = [],
  }: Partial<Omit<MainState, "connection">> = {},
): MainState {
  return { connection: new Connection(connection), workingApiKeys, claudeCodeLogin, models };
}
