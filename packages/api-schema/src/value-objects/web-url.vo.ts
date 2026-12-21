import * as Schema from "effect/Schema";

// Only web pages leave the app for the system browser; any other scheme could run something local.
export const WebUrl = Schema.String.pipe(
  Schema.check(Schema.isPattern(/^https?:\/\/[^\s/]/i)),
  Schema.brand("WebUrl"),
);
export type WebUrl = typeof WebUrl.Type;
