import type { ApiKey, ConnectionMethod } from "@dojo/api-schema";
import { Effect, type Redacted } from "effect";
import type { Connection } from "../../../domain/entities/connection.entity";
import { ConnectionRepository } from "../../../domain/repositories/connection.repository";
import { ProviderRepository } from "../../../domain/repositories/provider.repository";
import { InvalidApiKeyException } from "../../exceptions/connection/invalid-api-key.exception";
import { NoApiKeyException } from "../../exceptions/connection/no-api-key.exception";

export type UseConnectionRequest = { readonly method: ConnectionMethod };

// The Claude Code login goes in unchecked: the client applies it only after its own check passed.
export const useConnection = Effect.fn("useConnection")(function* (request: UseConnectionRequest) {
  const connections = yield* ConnectionRepository;
  const connection = yield* connections.get;
  if (request.method === "api-key") yield* ensureKeyWorks(yield* storedKey(connection));
  const next = connection.putInUse(request.method);
  yield* connections.save(next);
  return next;
});

const storedKey = (connection: Connection) =>
  Effect.fromOption(connection.apiKey).pipe(Effect.mapError(() => new NoApiKeyException()));

const ensureKeyWorks = Effect.fn(function* (key: Redacted.Redacted<ApiKey>) {
  const provider = yield* ProviderRepository;
  const check = yield* provider.checkConnection({ method: "api-key", apiKey: key });
  if (check !== "passed") return yield* new InvalidApiKeyException();
});
