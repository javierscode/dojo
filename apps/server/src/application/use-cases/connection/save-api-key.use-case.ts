import type { ApiKey } from "@dojo/api-schema";
import { Effect, type Redacted } from "effect";
import { Connection } from "../../../domain/entities/connection.entity";
import { ConnectionRepository } from "../../../domain/repositories/connection.repository";
import { ProviderRepository } from "../../../domain/repositories/provider.repository";
import { SessionSupervisor } from "../../supervisors/session/session.supervisor";

export type SaveApiKeyRequest = { readonly key: Redacted.Redacted<ApiKey> };

// Built from empty rather than the stored connection, so a working key replaces an unreadable file.
export const saveApiKey = Effect.fn("saveApiKey")(function* (request: SaveApiKeyRequest) {
  const connections = yield* ConnectionRepository;
  const provider = yield* ProviderRepository;
  const check = yield* provider.checkConnection({ method: "api-key", apiKey: request.key });
  const connection = yield* Connection.empty().putApiKeyInUse(request.key, check);
  yield* connections.save(connection);
  yield* (yield* SessionSupervisor).connectionChanged;
  return connection;
});
