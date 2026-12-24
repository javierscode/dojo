import * as Schema from "effect/Schema";
import { ConnectionMethod } from "../../value-objects/connection-method.vo";

export const ConnectionDto = Schema.Struct({
  inUse: Schema.NullOr(ConnectionMethod),
  hasApiKey: Schema.Boolean,
});
export type ConnectionDto = typeof ConnectionDto.Type;
