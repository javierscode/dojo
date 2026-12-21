import type { DojoId } from "@dojo/api-schema";
import { Effect, Option } from "effect";
import type { LessonProposal } from "../../../domain/entities/lesson-proposal.entity";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { DojoNotFoundException } from "../../exceptions/dojo/dojo-not-found.exception";

export type ListLessonsRequest = { readonly dojoId: DojoId };

/** A lesson as the Dojo's list shows it. */
export type LessonListing = { readonly _tag: "Proposed"; readonly proposal: LessonProposal };

/** The Dojo's lessons, by number: for now, the one being agreed. */
export const listLessons = Effect.fn("listLessons")(function* (request: ListLessonsRequest) {
  const dojos = yield* DojoRepository;
  const dojo = yield* dojos.get(request.dojoId);
  if (Option.isNone(dojo)) return yield* new DojoNotFoundException();
  return Option.toArray(
    Option.map(dojo.value.proposal, (proposal): LessonListing => ({ _tag: "Proposed", proposal })),
  );
});
