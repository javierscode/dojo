import type { ConnectionMethod } from "@dojo/api-schema";
import { Effect } from "effect";
import type { Connection } from "../../../domain/entities/connection.entity";
import { ConnectionRepository } from "../../../domain/repositories/connection.repository";
import { ProviderRepository } from "../../../domain/repositories/provider.repository";
import { NoApiKeyException } from "../../exceptions/connection/no-api-key.exception";

export type UseConnectionRequest = { readonly method: ConnectionMethod };

// The Claude Code login goes in unchecked: the client applies it only after its own check passed.
export const useConnection = Effect.fn("useConnection")(function* (request: UseConnectionRequest) {
  const connections = yield* ConnectionRepository;
  const connection = yield* connections.get;
  const next =
    request.method === "api-key"
      ? yield* putStoredKeyInUse(connection)
      : connection.putInUse(request.method);
  yield* connections.save(next);
  return next;
});

const putStoredKeyInUse = Effect.fn(function* (connection: Connection) {
  const provider = yield* ProviderRepository;
  const key = yield* Effect.fromOption(connection.apiKey).pipe(
    Effect.mapError(() => new NoApiKeyException()),
  );
  const check = yield* provider.checkConnection({ method: "api-key", apiKey: key });
  return yield* connection.putApiKeyInUse(key, check);
});
