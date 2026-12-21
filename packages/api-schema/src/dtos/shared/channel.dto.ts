import * as Schema from "effect/Schema";

export const Channel = Schema.Literals([
  "connection.get",
  "connection.checkClaudeCodeLogin",
  "connection.saveApiKey",
  "connection.use",
  "connection.listModels",
  "dojo.create",
  "dojo.list",
  "dojo.setModelAndEffort",
  "session.send",
  "session.getTranscript",
  "session.deleteQueued",
  "session.stop",
  "session.retry",
  "files.getMission",
]);
export type Channel = typeof Channel.Type;
