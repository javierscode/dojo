import * as Schema from "effect/Schema";

/** One source the tutor vetted; `note` is Markdown. */
export const ResourceDto = Schema.Struct({
  title: Schema.String,
  url: Schema.String,
  primary: Schema.Boolean,
  note: Schema.String,
});
export type ResourceDto = typeof ResourceDto.Type;
