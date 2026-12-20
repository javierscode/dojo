import type { ApiKey } from "@dojo/api-schema";
import { Effect, type Redacted } from "effect";
import { ConnectionRepository } from "../../../domain/repositories/connection.repository";
import { ProviderRepository } from "../../../domain/repositories/provider.repository";
import { InvalidApiKeyException } from "../../exceptions/connection/invalid-api-key.exception";

export type SaveApiKeyRequest = { readonly key: Redacted.Redacted<ApiKey> };

export const saveApiKey = Effect.fn("saveApiKey")(function* (request: SaveApiKeyRequest) {
  const connections = yield* ConnectionRepository;
  yield* ensureKeyWorks(request.key);
  const connection = (yield* connections.get).putApiKeyInUse(request.key);
  yield* connections.save(connection);
  return connection;
});

const ensureKeyWorks = Effect.fn(function* (key: Redacted.Redacted<ApiKey>) {
  const provider = yield* ProviderRepository;
  const check = yield* provider.checkConnection({ method: "api-key", apiKey: key });
  if (check !== "passed") return yield* new InvalidApiKeyException();
});
