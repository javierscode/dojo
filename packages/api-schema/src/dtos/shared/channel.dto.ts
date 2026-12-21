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
  "files.getResources",
  "files.listLearningRecords",
  "files.listReferences",
  "files.getReference",
  "lesson.list",
  "lesson.get",
  "lesson.answerQuiz",
  "lesson.answerBlock",
  "lesson.revealSolution",
  "app.openExternal",
]);
export type Channel = typeof Channel.Type;
