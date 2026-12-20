import type { DojoId, MessageText } from "@dojo/api-schema";
import { Effect, Option } from "effect";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { DojoNotFoundException } from "../../exceptions/dojo/dojo-not-found.exception";
import { SessionSupervisor } from "../../supervisors/session/session.supervisor";

export type SendMessageRequest = { readonly dojoId: DojoId; readonly text: MessageText };

export const sendMessage = Effect.fn("sendMessage")(function* (request: SendMessageRequest) {
  yield* requireDojo(request.dojoId);
  const supervisor = yield* SessionSupervisor;
  return yield* supervisor.send(request.dojoId, { text: request.text });
});

const requireDojo = Effect.fn(function* (id: DojoId) {
  const dojos = yield* DojoRepository;
  const dojo = yield* dojos.get(id);
  if (Option.isNone(dojo)) return yield* new DojoNotFoundException();
  return dojo.value;
});
