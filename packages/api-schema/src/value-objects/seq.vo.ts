import * as Schema from "effect/Schema";

// A Dojo's event counter; 0 is a Dojo with no events yet.
export const Seq = Schema.Int.pipe(
  Schema.check(Schema.isGreaterThanOrEqualTo(0)),
  Schema.brand("Seq"),
);
export type Seq = typeof Seq.Type;
