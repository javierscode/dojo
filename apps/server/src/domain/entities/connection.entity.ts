import { ConnectionMethod } from "@dojo/api-schema";
import { Option, Schema } from "effect";
import { ApiKey } from "../value-objects/api-key.vo";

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
}
