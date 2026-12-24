import * as Schema from "effect/Schema";

// Kept as typed, line breaks included; only a message with no visible text is refused.
export const MessageText = Schema.String.pipe(
  Schema.check(Schema.isPattern(/\S/)),
  Schema.brand("MessageText"),
);
export type MessageText = typeof MessageText.Type;
