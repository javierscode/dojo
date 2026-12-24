import type { DojoId, Effort, ModelId } from "@dojo/api-schema";
import { Effect, Option } from "effect";
import { DojoRepository } from "@/domain/repositories/dojo.repository";
import { DojoNotFoundException } from "@/application/exceptions/dojo/dojo-not-found.exception";
import { EffortNotSupportedException } from "@/application/exceptions/dojo/effort-not-supported.exception";
import { UnknownModelException } from "@/application/exceptions/dojo/unknown-model.exception";
import { SessionSupervisor } from "@/application/supervisors/session/session.supervisor";
import { listModels } from "@/application/use-cases/connection/list-models.use-case";

export type SetModelAndEffortRequest = {
  readonly dojoId: DojoId;
  readonly model: ModelId;
  readonly effort: Option.Option<Effort>;
};

// Stored before it is applied, so a session that opens later still starts with the choice.
export const setModelAndEffort = Effect.fn("setModelAndEffort")(function* (
  request: SetModelAndEffortRequest,
) {
  const dojos = yield* DojoRepository;
  const supervisor = yield* SessionSupervisor;
  if (Option.isNone(yield* dojos.get(request.dojoId))) return yield* new DojoNotFoundException();
  const models = yield* listModels();
  const model = models.find((offered) => offered.id === request.model);
  if (model === undefined) return yield* new UnknownModelException();
  if (!model.supports(request.effort)) return yield* new EffortNotSupportedException();
  // Read again: the session may have recorded its native id while the models were listed.
  const updated = yield* dojos.update(request.dojoId, (dojo) =>
    dojo.withModelAndEffort(request.model, request.effort),
  );
  if (Option.isNone(updated)) return yield* new DojoNotFoundException();
  yield* supervisor.setModelAndEffort(request.dojoId, request.model, request.effort);
  return { model: request.model, effort: request.effort };
});
