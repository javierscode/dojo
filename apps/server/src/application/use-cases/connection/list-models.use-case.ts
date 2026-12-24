import { Effect, Option } from "effect";
import { ConnectionRepository } from "../../../domain/repositories/connection.repository";
import { ProviderRepository } from "../../../domain/repositories/provider.repository";
import { NoConnectionException } from "../../exceptions/dojo/no-connection.exception";

export const listModels = Effect.fn("listModels")(function* () {
  const connections = yield* ConnectionRepository;
  const provider = yield* ProviderRepository;
  const connection = yield* connections.get;
  if (Option.isNone(connection.credentials)) return yield* new NoConnectionException();
  return yield* provider.listModels(connection.credentials.value);
});
