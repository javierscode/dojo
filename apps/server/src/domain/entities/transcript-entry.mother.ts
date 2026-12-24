import { Seq } from "@dojo/api-schema";
import { DateTime } from "effect";
import { TranscriptEntry } from "./transcript-entry.entity";

export function create(
  overrides: Partial<ConstructorParameters<typeof TranscriptEntry>[0]> = {},
): TranscriptEntry {
  return new TranscriptEntry({
    seq: Seq.make(1),
    at: DateTime.makeUnsafe("2026-12-20T12:00:00Z"),
    event: { _tag: "TutorTextDelta", text: "Hola" },
    ...overrides,
  });
}
