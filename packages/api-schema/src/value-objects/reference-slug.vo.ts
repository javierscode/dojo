import * as Schema from "effect/Schema";

// The slug names a file in the Dojo's `reference/`, so it must never carry a path.
export const ReferenceSlug = Schema.String.pipe(
  Schema.check(Schema.isPattern(/^[a-z0-9-]+$/)),
  Schema.brand("ReferenceSlug"),
);
export type ReferenceSlug = typeof ReferenceSlug.Type;
