import * as Schema from "effect/Schema";

const MAX_BYTES = 64 * 1024;

/** What a `custom` block saves, its answer or its UI state: any JSON value up to 64 KiB as JSON. */
export const BlockValue = Schema.Json.pipe(
  Schema.check(Schema.makeFilter((value) => utf8Length(JSON.stringify(value)) <= MAX_BYTES)),
);
export type BlockValue = typeof BlockValue.Type;

// Counted by hand: the package compiles without the DOM's TextEncoder.
function utf8Length(text: string): number {
  let bytes = 0;
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}
