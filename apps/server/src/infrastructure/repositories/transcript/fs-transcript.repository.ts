import { type FileHandle, mkdir, open, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { DojoId } from "@dojo/api-schema";
import { Effect, Layer, Option, Schema } from "effect";
import { TranscriptEntry } from "../../../domain/entities/transcript-entry.entity";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { TranscriptRepository } from "../../../domain/repositories/transcript.repository";
import type { SessionId } from "../../../domain/value-objects/session-id.vo";

/** Each session's transcript is `.dojo/sessions/<sessionId>.jsonl` in its Dojo's folder. */
export const layer = Layer.effect(
  TranscriptRepository,
  Effect.gen(function* () {
    const dojos = yield* DojoRepository;
    const file = (dojoId: DojoId, sessionId: SessionId) =>
      join(dojos.folder(dojoId), ".dojo", "sessions", `${sessionId}.jsonl`);
    return TranscriptRepository.of({
      append: (dojoId, sessionId, entry) =>
        encodeLine(entry).pipe(
          Effect.flatMap((line) => appendLine(file(dojoId, sessionId), line)),
          Effect.mapError(toInfrastructureException),
        ),
      read: (dojoId, sessionId) =>
        readIfPresent(file(dojoId, sessionId)).pipe(
          Effect.flatMap((text) =>
            Effect.forEach(completeLines(Option.getOrElse(text, () => "")), (line) =>
              decodeLine(line),
            ),
          ),
          Effect.mapError(toInfrastructureException),
        ),
    });
  }),
);

const TranscriptLine = Schema.fromJsonString(Schema.toCodecJson(TranscriptEntry));

const encodeLine = Schema.encodeEffect(TranscriptLine);
const decodeLine = Schema.decodeUnknownEffect(TranscriptLine);

// Every line ends in a newline, so text after the last one is a line a quit cut short.
function completeLines(text: string): ReadonlyArray<string> {
  return text.split("\n").slice(0, -1);
}

const appendLine = (path: string, line: string) =>
  Effect.tryPromise(async () => {
    await mkdir(dirname(path), { recursive: true });
    const file = await open(path, "a+");
    try {
      await dropCutLine(file);
      await file.appendFile(`${line}\n`, "utf8");
    } finally {
      await file.close();
    }
  });

// A line glued to one a quit cut short would make a whole line that never decodes, and every
// read after it would fail.
async function dropCutLine(file: FileHandle): Promise<void> {
  const { size } = await file.stat();
  if (size === 0) return;
  const { buffer } = await file.read(Buffer.alloc(1), 0, 1, size - 1);
  if (buffer[0] === NEWLINE) return;
  const content = Buffer.alloc(size);
  await file.read(content, 0, size, 0);
  await file.truncate(content.lastIndexOf(NEWLINE) + 1);
}

const NEWLINE = 0x0a;

const readIfPresent = (path: string) =>
  Effect.tryPromise(async () => {
    try {
      return Option.some(await readFile(path, "utf8"));
    } catch (error) {
      if (isMissingFile(error)) return Option.none<string>();
      throw error;
    }
  });

function isMissingFile(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

function toInfrastructureException(cause: unknown): InfrastructureException {
  return new InfrastructureException({ cause });
}
