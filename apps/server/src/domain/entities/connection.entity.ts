import { ApiKey, ConnectionMethod } from "@dojo/api-schema";
import { Effect, Option, type Redacted, Schema } from "effect";
import { InvalidApiKeyException } from "@/domain/exceptions/invalid-api-key.exception";
import type { ConnectionCheck } from "@/domain/value-objects/connection-check.vo";
import type { Credentials } from "@/domain/value-objects/credentials.vo";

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

  /** What a session signs in with: the method in use, with the key when it is the API key. */
  get credentials(): Option.Option<Credentials> {
    return Option.flatMap(this.inUse, (method): Option.Option<Credentials> =>
      method === "claude-code"
        ? Option.some({ method })
        : Option.map(this.apiKey, (apiKey) => ({ method, apiKey })),
    );
  }

  putInUse(method: ConnectionMethod): Connection {
    return new Connection({ inUse: Option.some(method), apiKey: this.apiKey });
  }
}
