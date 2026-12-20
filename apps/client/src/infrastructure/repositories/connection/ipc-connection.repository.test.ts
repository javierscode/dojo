import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import { TestClock } from "effect/testing";
import type { Connection } from "../../../domain/entities/connection.entity";
import { ConnectionRepository } from "../../../domain/repositories/connection.repository";
import { connectionRepositoryConformance } from "./connection.repository.conformance";
import { type Invoke, layer } from "./ipc-connection.repository";

connectionRepositoryConformance((connection: Connection) =>
  layer(async () => ({
    status: 200,
    body: { inUse: connection.inUse, hasApiKey: connection.hasApiKey },
  })),
);

describe("IpcConnectionRepository", () => {
  describe("given main never answers", () => {
    it.effect("should fail to get the connection after 3 attempts", () =>
      Effect.gen(function* () {
        // Given
        const invoke = countingInvoke(() => new Promise(() => {}));
        const connections = yield* ConnectionRepository.pipe(Effect.provide(layer(invoke)));

        // When
        const fiber = yield* Effect.forkChild(Effect.flip(connections.get));
        yield* TestClock.adjust("1 minute");
        const error = yield* Fiber.join(fiber);

        // Then
        expect({ attempts: invoke.attempts(), error: error._tag }).toEqual({
          attempts: 3,
          error: "InfrastructureException",
        });
      }),
    );
  });

  describe("given main answers with a body that breaks the DTO", () => {
    it.effect("should fail to get the connection, without retrying", () =>
      Effect.gen(function* () {
        // Given
        const invoke = countingInvoke(async () => ({ status: 200, body: { inUse: "claude-ai" } }));
        const connections = yield* ConnectionRepository.pipe(Effect.provide(layer(invoke)));

        // When
        const error = yield* Effect.flip(connections.get);

        // Then
        expect({ attempts: invoke.attempts(), error: error._tag }).toEqual({
          attempts: 1,
          error: "InfrastructureException",
        });
      }),
    );
  });

  describe("given main fails with an internal error", () => {
    it.effect("should fail to get the connection after 3 attempts", () =>
      Effect.gen(function* () {
        // Given
        const invoke = countingInvoke(async () => ({
          status: 500,
          body: { _tag: "InternalError" },
        }));
        const connections = yield* ConnectionRepository.pipe(Effect.provide(layer(invoke)));

        // When
        const fiber = yield* Effect.forkChild(Effect.flip(connections.get));
        yield* TestClock.adjust("1 minute");
        const error = yield* Fiber.join(fiber);

        // Then
        expect({ attempts: invoke.attempts(), error: error._tag }).toEqual({
          attempts: 3,
          error: "InfrastructureException",
        });
      }),
    );
  });
});

function countingInvoke(answer: Invoke): Invoke & { attempts: () => number } {
  let attempts = 0;
  const invoke = (channel: Parameters<Invoke>[0], body: unknown) => {
    attempts += 1;
    return answer(channel, body);
  };
  return Object.assign(invoke, { attempts: () => attempts });
}
