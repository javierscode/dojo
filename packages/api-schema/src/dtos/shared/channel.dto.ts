import * as Schema from "effect/Schema";

export const Channel = Schema.Literals([
  "connection.get",
  "connection.checkClaudeCodeLogin",
  "connection.saveApiKey",
  "connection.use",
  "dojo.create",
  "dojo.list",
  "session.send",
  "session.getTranscript",
]);
export type Channel = typeof Channel.Type;
