import { appendFile, mkdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { DojoId } from "@dojo/api-schema";
import { Effect, Layer, Option, Schema } from "effect";
import { TranscriptEntry } from "../../../domain/entities/transcript-entry.entity";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { TranscriptRepository } from "../../../domain/repositories/transcript.repository";
import type { SessionId } from "../../../domain/value-objects/session-id.vo";

/** Each session's transcript is `<root>/<dojoId>/.dojo/sessions/<sessionId>.jsonl`. */
export const layer = (options: { root: string }) => {
  const file = (dojoId: DojoId, sessionId: SessionId) =>
    join(options.root, dojoId, ".dojo", "sessions", `${sessionId}.jsonl`);
  return Layer.succeed(
    TranscriptRepository,
    TranscriptRepository.of({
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
    }),
  );
};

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
    await appendFile(path, `${line}\n`, "utf8");
  });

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
