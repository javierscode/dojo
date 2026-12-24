import { ApiKey, ConnectionMethod } from "@dojo/api-schema";
import { Effect, Option, type Redacted, Schema } from "effect";
import { InvalidApiKeyException } from "../exceptions/invalid-api-key.exception";
import type { ConnectionCheck } from "../value-objects/connection-check.vo";

export class Connection extends Schema.Class<Connection, { readonly brand: unique symbol }>(
  "Connection",
)({
  inUse: Schema.Option(ConnectionMethod),
  apiKey: Schema.Option(Schema.Redacted(ApiKey)),
}) {
  static empty(): Connection {
    return new Connection({ inUse: Option.none(), apiKey: Option.none() });
  }

  get hasApiKey(): boolean {
    return Option.isSome(this.apiKey);
  }

  putApiKeyInUse(
    apiKey: Redacted.Redacted<ApiKey>,
    check: ConnectionCheck,
  ): Effect.Effect<Connection, InvalidApiKeyException> {
    return check === "passed"
      ? Effect.succeed(
          new Connection({ inUse: Option.some("api-key"), apiKey: Option.some(apiKey) }),
        )
      : Effect.fail(new InvalidApiKeyException());
  }

  putInUse(method: ConnectionMethod): Connection {
    return new Connection({ inUse: Option.some(method), apiKey: this.apiKey });
  }
}
