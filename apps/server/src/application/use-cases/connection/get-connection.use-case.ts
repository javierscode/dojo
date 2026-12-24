import { Effect } from "effect";
import { ConnectionRepository } from "../../../domain/repositories/connection.repository";

export const getConnection = Effect.fn("getConnection")(function* () {
  const connections = yield* ConnectionRepository;
  return yield* connections.get;
});
