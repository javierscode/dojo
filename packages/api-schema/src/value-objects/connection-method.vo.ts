import * as Schema from "effect/Schema";

export const ConnectionMethod = Schema.Literals(["claude-code", "api-key"]);
export type ConnectionMethod = typeof ConnectionMethod.Type;
