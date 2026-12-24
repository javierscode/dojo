import type { DojoId } from "@dojo/api-schema";
import { Context, type Effect, type Scope } from "effect";

/** Where a session reaches the app's tools, and the bearer token that names its Dojo. */
export interface McpConnection {
  readonly url: string;
  readonly token: string;
}

/** The app's local MCP server, which runs the app tools for every session. */
export class McpServerRepository extends Context.Service<
  McpServerRepository,
  {
    /** A token that reaches only `dojoId`'s tools, until the scope closes. */
    readonly connect: (dojoId: DojoId) => Effect.Effect<McpConnection, never, Scope.Scope>;
  }
>()("server/domain/repositories/McpServerRepository") {}
