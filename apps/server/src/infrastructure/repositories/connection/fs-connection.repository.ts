import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { ConnectionMethod } from "@dojo/api-schema";
import { Effect, Layer, Option, Redacted, Schema } from "effect";
import { Connection } from "../../../domain/entities/connection.entity";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { ConnectionRepository } from "../../../domain/repositories/connection.repository";
import { ApiKey } from "../../../domain/value-objects/api-key.vo";

export type Encrypt = (plain: string) => Promise<Uint8Array>;
export type Decrypt = (cipher: Uint8Array) => Promise<string>;

export const layer = (options: { path: string; encrypt: Encrypt; decrypt: Decrypt }) =>
  Layer.succeed(
    ConnectionRepository,
    ConnectionRepository.of({
      get: readConnection(options),
      save: (connection) => writeConnection(options, connection),
    }),
  );

const ConnectionFile = Schema.fromJsonString(
  Schema.Struct({
    version: Schema.Literal(1),
    inUse: Schema.NullOr(ConnectionMethod),
    apiKey: Schema.NullOr(Schema.Uint8ArrayFromBase64),
  }),
);

const decodeConnectionFile = Schema.decodeUnknownEffect(ConnectionFile);
const encodeConnectionFile = Schema.encodeEffect(ConnectionFile);
const decodeApiKey = Schema.decodeUnknownEffect(ApiKey);

const readConnection = (options: { path: string; decrypt: Decrypt }) =>
  Effect.gen(function* () {
    const text = yield* readIfPresent(options.path);
    if (Option.isNone(text)) return Connection.empty();
    const file = yield* decodeConnectionFile(text.value);
    const apiKey =
      file.apiKey === null
        ? Option.none()
        : Option.some(Redacted.make(yield* decrypt(options.decrypt, file.apiKey)));
    return new Connection({ inUse: Option.fromNullOr(file.inUse), apiKey });
  }).pipe(Effect.mapError(toInfrastructureException));

const writeConnection = (options: { path: string; encrypt: Encrypt }, connection: Connection) =>
  Effect.gen(function* () {
    const apiKey = Option.isSome(connection.apiKey)
      ? yield* encrypt(options.encrypt, Redacted.value(connection.apiKey.value))
      : null;
    const text = yield* encodeConnectionFile({
      version: 1,
      inUse: Option.getOrNull(connection.inUse),
      apiKey,
    });
    yield* writeAtomically(options.path, text);
  }).pipe(Effect.mapError(toInfrastructureException));

const readIfPresent = (path: string) =>
  Effect.tryPromise(async () => {
    try {
      return Option.some(await readFile(path, "utf8"));
    } catch (error) {
      if (isMissingFile(error)) return Option.none<string>();
      throw error;
    }
  });

const decrypt = (run: Decrypt, cipher: Uint8Array) =>
  Effect.tryPromise(() => run(cipher)).pipe(Effect.flatMap(decodeApiKey));

const encrypt = (run: Encrypt, plain: string) => Effect.tryPromise(() => run(plain));

// A quit mid-write leaves the temporary file behind, never a half-written connection.json.
const writeAtomically = (path: string, text: string) =>
  Effect.tryPromise(async () => {
    const temporary = `${path}.${randomUUID()}.tmp`;
    await mkdir(dirname(path), { recursive: true });
    try {
      await writeFile(temporary, text, { encoding: "utf8", mode: 0o600 });
      await rename(temporary, path);
    } catch (error) {
      await rm(temporary, { force: true });
      throw error;
    }
  });

function isMissingFile(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

function toInfrastructureException(cause: unknown): InfrastructureException {
  return new InfrastructureException({ cause });
}
