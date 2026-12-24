import * as Schema from "effect/Schema";

export const DojoTopic = Schema.Trim.pipe(
  Schema.check(Schema.isNonEmpty()),
  Schema.brand("DojoTopic"),
);
export type DojoTopic = typeof DojoTopic.Type;
