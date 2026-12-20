import { ApiKey, ConnectionMethod } from "@dojo/api-schema";
import { Option, type Redacted, Schema } from "effect";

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

  putApiKeyInUse(apiKey: Redacted.Redacted<ApiKey>): Connection {
    return new Connection({ inUse: Option.some("api-key"), apiKey: Option.some(apiKey) });
  }

  putInUse(method: ConnectionMethod): Connection {
    return new Connection({ inUse: Option.some(method), apiKey: this.apiKey });
  }
}
