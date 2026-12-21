import { randomBytes } from "node:crypto";
import type { DojoId } from "@dojo/api-schema";
import { Context, Effect, Layer, Ref } from "effect";
import { McpServerRepository } from "../../../domain/repositories/mcp-server.repository";

export interface InMemoryMcpConnection {
  readonly dojoId: DojoId;
  readonly token: string;
}

export class InMemoryMcpServerStore extends Context.Service<
  InMemoryMcpServerStore,
  {
    /** Where the server would listen; nothing listens there. */
    readonly url: string;
    /** The tokens still open, in the order they were given. */
    readonly connections: Ref.Ref<ReadonlyArray<InMemoryMcpConnection>>;
  }
>()("server/infrastructure/repositories/mcp-server/InMemoryMcpServerStore") {}

const storeLayer = Layer.effect(
  InMemoryMcpServerStore,
  Effect.map(Ref.make<ReadonlyArray<InMemoryMcpConnection>>([]), (connections) =>
    InMemoryMcpServerStore.of({ url: "http://127.0.0.1:4100/mcp", connections }),
  ),
);

export const layer = Layer.effect(
  McpServerRepository,
  Effect.gen(function* () {
    const store = yield* InMemoryMcpServerStore;
    return McpServerRepository.of({
      connect: (dojoId) =>
        Effect.acquireRelease(
          Effect.sync(() => ({ dojoId, token: randomBytes(32).toString("hex") })).pipe(
            Effect.tap((connection) =>
              Ref.update(store.connections, (all) => [...all, connection]),
            ),
          ),
          (connection) =>
            Ref.update(store.connections, (all) => all.filter((open) => open !== connection)),
        ).pipe(Effect.map(({ token }) => ({ url: store.url, token }))),
    });
  }),
).pipe(Layer.provideMerge(storeLayer));
