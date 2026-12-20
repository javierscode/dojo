import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "@effect/vitest";
import { Effect, Layer, Option, Redacted } from "effect";
import { Connection } from "../../../domain/entities/connection.entity";
import { ConnectionRepository } from "../../../domain/repositories/connection.repository";
import { ApiKey } from "../../../domain/value-objects/api-key.vo";
import { connectionRepositoryConformance } from "./connection.repository.conformance";
import { type Decrypt, type Encrypt, layer } from "./fs-connection.repository";

connectionRepositoryConformance(
  Layer.unwrap(Effect.map(temporaryFolder(), (folder) => layerIn(folder))),
);

describe("FsConnectionRepository", () => {
  describe("given a connection.json of version 1", () => {
    it.effect("should read the connection in use", () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* temporaryFolder();
        yield* writeConnectionFile(folder, { version: 1, inUse: "claude-code", apiKey: null });
        const connections = yield* ConnectionRepository.pipe(Effect.provide(layerIn(folder)));

        // When
        const connection = yield* connections.get;

        // Then
        expect({ inUse: connection.inUse, apiKey: connection.apiKey }).toEqual({
          inUse: Option.some("claude-code"),
          apiKey: Option.none(),
        });
      }),
    );
  });

  describe("given a connection.json of another version", () => {
    it.effect("should fail to read it", () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* temporaryFolder();
        yield* writeConnectionFile(folder, { version: 2, inUse: null, apiKey: null });
        const connections = yield* ConnectionRepository.pipe(Effect.provide(layerIn(folder)));

        // When
        const error = yield* Effect.flip(connections.get);

        // Then
        expect(error._tag).toEqual("InfrastructureException");
      }),
    );
  });

  describe("given a connection with a key", () => {
    it.effect("should save the key encrypted in base64, through a rename", () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* temporaryFolder();
        const connections = yield* ConnectionRepository.pipe(Effect.provide(layerIn(folder)));

        // When
        yield* connections.save(
          new Connection({
            inUse: Option.some("api-key"),
            apiKey: Option.some(Redacted.make(ApiKey.make("sk-ant-good"))),
          }),
        );

        // Then
        expect(yield* folderContents(folder)).toEqual({
          entries: ["connection.json"],
          file: { version: 1, inUse: "api-key", apiKey: "ZG9vZy10bmEta3M=" },
        });
      }),
    );
  });
});

// A reversible stand-in for safeStorage: the key reversed, so the test can spot it in the file.
const encrypt: Encrypt = async (plain) => new TextEncoder().encode(reverse(plain));

const decrypt: Decrypt = async (cipher) => reverse(new TextDecoder().decode(cipher));

function reverse(text: string): string {
  return [...text].reverse().join("");
}

function layerIn(folder: string) {
  return layer({ path: join(folder, "connection.json"), encrypt, decrypt });
}

function writeConnectionFile(folder: string, content: unknown) {
  return Effect.promise(() => writeFile(join(folder, "connection.json"), JSON.stringify(content)));
}

function folderContents(folder: string) {
  return Effect.promise(async () => ({
    entries: await readdir(folder),
    file: JSON.parse(await readFile(join(folder, "connection.json"), "utf8")) as unknown,
  }));
}

function temporaryFolder() {
  return Effect.acquireRelease(
    Effect.promise(() => mkdtemp(join(tmpdir(), "dojo-connection-"))),
    (folder) => Effect.promise(() => rm(folder, { recursive: true, force: true })),
  );
}
