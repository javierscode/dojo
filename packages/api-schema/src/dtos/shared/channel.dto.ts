import * as Schema from "effect/Schema";

export const Channel = Schema.Literals(["connection.get"]);
export type Channel = typeof Channel.Type;
