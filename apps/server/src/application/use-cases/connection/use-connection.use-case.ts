import type { ConnectionMethod } from "@dojo/api-schema";
import { Effect } from "effect";
import { Connection } from "../../../domain/entities/connection.entity";
import { ConnectionRepository } from "../../../domain/repositories/connection.repository";
import { ProviderRepository } from "../../../domain/repositories/provider.repository";
import { NoApiKeyException } from "../../exceptions/connection/no-api-key.exception";
import { SessionSupervisor } from "../../supervisors/session/session.supervisor";

export type UseConnectionRequest = { readonly method: ConnectionMethod };

// The Claude Code login goes in unchecked: the client applies it only after its own check passed.
export const useConnection = Effect.fn("useConnection")(function* (request: UseConnectionRequest) {
  const connections = yield* ConnectionRepository;
  const next =
    request.method === "api-key"
      ? yield* putStoredKeyInUse(yield* connections.get)
      : (yield* readOrEmpty).putInUse(request.method);
  yield* connections.save(next);
  yield* (yield* SessionSupervisor).connectionChanged;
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

// The login needs nothing stored, so an unreadable file must not lock it out. Like saveApiKey,
// it then writes over that file and loses any key it held.
const readOrEmpty = Effect.gen(function* () {
  const connections = yield* ConnectionRepository;
  return yield* connections.get.pipe(
    Effect.tapError((error) => Effect.logWarning("connection.json unreadable", error.cause)),
    Effect.orElseSucceed(() => Connection.empty()),
  );
});
