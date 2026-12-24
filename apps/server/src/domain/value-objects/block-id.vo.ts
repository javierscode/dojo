import { Schema } from "effect";

// An id keys the block's answers in the progress file and sits in the info string as `id=<id>`.
export const BlockId = Schema.String.pipe(
  Schema.check(Schema.isPattern(/^[A-Za-z0-9_-]+$/)),
  Schema.brand("BlockId"),
);
export type BlockId = typeof BlockId.Type;
