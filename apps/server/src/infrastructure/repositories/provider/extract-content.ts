import { Option } from "effect";

/** The `content` the partial JSON input of a `Write` holds so far, once its string has started. */
export function extractContent(partial: string): Option.Option<string> {
  return Option.map(stringField(partial, "content"), (field) => field.value);
}

/** The `file_path` the partial JSON input of a `Write` names, once its string has closed. */
export function extractFilePath(partial: string): Option.Option<string> {
  return Option.flatMap(stringField(partial, "file_path"), (field) =>
    field.closed ? Option.some(field.value) : Option.none(),
  );
}

interface StringField {
  readonly value: string;
  readonly closed: boolean;
}

// Walks the top-level keys of the object the partial JSON starts, without parsing it whole: the
// input of a Write arrives in deltas, and only a finished one is valid JSON.
function stringField(partial: string, key: string): Option.Option<StringField> {
  const reader = { text: partial, at: 0 };
  skipSpace(reader);
  if (partial[reader.at] !== "{") return Option.none();
  reader.at += 1;
  for (;;) {
    skipSpace(reader);
    if (partial[reader.at] !== '"') return Option.none();
    const name = readString(reader);
    if (!name.closed) return Option.none();
    skipSpace(reader);
    if (partial[reader.at] !== ":") return Option.none();
    reader.at += 1;
    skipSpace(reader);
    if (reader.at >= partial.length) return Option.none();
    if (partial[reader.at] === '"') {
      const value = readString(reader);
      if (name.value === key) return Option.some(value);
      if (!value.closed) return Option.none();
    } else if (name.value === key || !skipValue(reader)) return Option.none();
    skipSpace(reader);
    if (partial[reader.at] !== ",") return Option.none();
    reader.at += 1;
  }
}

interface Reader {
  readonly text: string;
  at: number;
}

function skipSpace(reader: Reader): void {
  while (/\s/.test(reader.text[reader.at] ?? "")) reader.at += 1;
}

const ESCAPES: Readonly<Record<string, string>> = {
  '"': '"',
  "\\": "\\",
  "/": "/",
  b: "\b",
  f: "\f",
  n: "\n",
  r: "\r",
  t: "\t",
};

// Reads the string that opens at the reader, up to its closing quote or the end of the text. An
// escape cut by the end is dropped, and so is the first half of a surrogate pair whose second
// half has not arrived, so what is read only ever grows.
function readString(reader: Reader): StringField {
  const { text } = reader;
  let value = "";
  reader.at += 1;
  while (reader.at < text.length) {
    const char = text[reader.at] ?? "";
    if (char === '"') {
      reader.at += 1;
      return { value, closed: true };
    }
    if (char !== "\\") {
      value += char;
      reader.at += 1;
      continue;
    }
    const kind = text[reader.at + 1];
    if (kind === undefined) break;
    if (kind === "u") {
      const hex = text.slice(reader.at + 2, reader.at + 6);
      if (!/^[0-9a-fA-F]{4}$/.test(hex)) break;
      value += String.fromCharCode(Number.parseInt(hex, 16));
      reader.at += 6;
      continue;
    }
    value += ESCAPES[kind] ?? kind;
    reader.at += 2;
  }
  reader.at = text.length;
  return { value: withoutLoneHighSurrogate(value), closed: false };
}

function withoutLoneHighSurrogate(value: string): string {
  const last = value.charCodeAt(value.length - 1);
  return last >= 0xd800 && last <= 0xdbff ? value.slice(0, -1) : value;
}

// Skips a value that is not a string: a number, a literal, an object or an array. Answers whether
// the whole value is there.
function skipValue(reader: Reader): boolean {
  const { text } = reader;
  let depth = 0;
  while (reader.at < text.length) {
    const char = text[reader.at] ?? "";
    if (char === '"') {
      if (!readString(reader).closed) return false;
      continue;
    }
    if (char === "{" || char === "[") depth += 1;
    else if (char === "}" || char === "]") {
      if (depth === 0) return true;
      depth -= 1;
    } else if (char === "," && depth === 0) return true;
    reader.at += 1;
  }
  return false;
}
