import * as Schema from "effect/Schema";

/** Who sent a message to the tutor: the learner, or the app on their behalf. */
export const MessageSender = Schema.Literals(["learner", "app"]);
export type MessageSender = typeof MessageSender.Type;
