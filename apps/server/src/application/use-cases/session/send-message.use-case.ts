import type { DojoId } from "@dojo/api-schema";
import { Effect, Option } from "effect";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { toTutorText } from "../../../domain/services/tutor-text.service";
import type { Message } from "../../../domain/value-objects/message.vo";
import { DojoNotFoundException } from "../../exceptions/dojo/dojo-not-found.exception";
import { SessionSupervisor } from "../../supervisors/session/session.supervisor";

export type SendMessageRequest = { readonly dojoId: DojoId; readonly message: Message };

export const sendMessage = Effect.fn("sendMessage")(function* (request: SendMessageRequest) {
  yield* requireDojo(request.dojoId);
  const supervisor = yield* SessionSupervisor;
  const text = toTutorText(request.message);
  // Plain text says it all, so only a message that quotes passages keeps its segments.
  const quotes = request.message.some((segment) => segment._tag === "Passage");
  return yield* supervisor.send(
    request.dojoId,
    quotes ? { text, segments: request.message } : { text },
  );
});

const requireDojo = Effect.fn(function* (id: DojoId) {
  const dojos = yield* DojoRepository;
  const dojo = yield* dojos.get(id);
  if (Option.isNone(dojo)) return yield* new DojoNotFoundException();
  return dojo.value;
});
