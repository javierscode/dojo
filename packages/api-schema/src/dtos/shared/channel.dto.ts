import * as Schema from "effect/Schema";

export const Channel = Schema.Literals([
  "connection.get",
  "connection.saveApiKey",
  "connection.use",
]);
export type Channel = typeof Channel.Type;
