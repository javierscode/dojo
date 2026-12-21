import { DojoId, type DojoTopic, type Effort, type ModelId } from "@dojo/api-schema";
import { DateTime, Effect, Option } from "effect";
import { Dojo } from "../../../domain/entities/dojo.entity";
import { ConnectionRepository } from "../../../domain/repositories/connection.repository";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { NoConnectionException } from "../../exceptions/dojo/no-connection.exception";
import { SessionSupervisor } from "../../supervisors/session/session.supervisor";
import type { ListedDojo } from "./list-dojos.use-case";

export type CreateDojoRequest = {
  readonly topic: DojoTopic;
  readonly model: Option.Option<ModelId>;
  readonly effort: Option.Option<Effort>;
};

// The Dojo is saved before its session opens, because the tutor works inside its folder.
export const createDojo = Effect.fn("createDojo")(function* (request: CreateDojoRequest) {
  yield* requireConnection();
  const dojos = yield* DojoRepository;
  const supervisor = yield* SessionSupervisor;
  const dojo = Dojo.create({
    id: DojoId.make(crypto.randomUUID()),
    topic: request.topic,
    createdAt: yield* DateTime.now,
    model: request.model,
    effort: request.effort,
  });
  yield* dojos.save(dojo);
  yield* supervisor.start(dojo);
  // A new Dojo has no mission and no lesson yet.
  return {
    dojo,
    phase: "planning",
    turn: yield* supervisor.turn(dojo.id),
    name: dojo.topic,
    missionSaved: false,
  } satisfies ListedDojo;
});

const requireConnection = Effect.fn(function* () {
  const connections = yield* ConnectionRepository;
  const connection = yield* connections.get;
  if (Option.isNone(connection.credentials)) return yield* new NoConnectionException();
});
