import * as Schema from "effect/Schema";

export const QueuedMessageId = Schema.String.pipe(
  Schema.check(Schema.isUUID()),
  Schema.brand("QueuedMessageId"),
);
export type QueuedMessageId = typeof QueuedMessageId.Type;
