import { ConnectionMethod } from "@dojo/api-schema";
import * as Schema from "effect/Schema";

export class Connection extends Schema.Class<Connection, { readonly brand: unique symbol }>(
  "Connection",
)({
  inUse: Schema.NullOr(ConnectionMethod),
  hasApiKey: Schema.Boolean,
}) {}
