import type * as Api from "@dojo/api-schema";
import { type DojoId, LessonNumber } from "@dojo/api-schema";
import { Effect, Option } from "effect";
import { LessonProposal } from "../../../domain/entities/lesson-proposal.entity";
import { ClientEventRepository } from "../../../domain/repositories/client-event.repository";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { LessonProgressRepository } from "../../../domain/repositories/lesson-progress.repository";
import { DojoNotFoundException } from "../../exceptions/dojo/dojo-not-found.exception";
import { WarmupRequiredException } from "../../exceptions/lesson/warmup-required.exception";

export type ProposeLessonRequest = {
  readonly dojoId: DojoId;
  readonly title: string;
  readonly objective: string;
  readonly duration: number;
  readonly warmup: Option.Option<string>;
};

/**
 * Keeps the tutor's proposal for the Dojo's next lesson, replacing any before it, and tells the
 * client. The next lesson is the one after the last published.
 */
export const proposeLesson = Effect.fn("proposeLesson")(function* (request: ProposeLessonRequest) {
  const dojos = yield* DojoRepository;
  const progress = yield* LessonProgressRepository;
  const clientEvents = yield* ClientEventRepository;
  // Publishing ends the proposal, so an unpublished proposal keeps its number. Files on disk
  // don't count: the proposal's own file may already be written.
  const published = (yield* progress.list(request.dojoId))
    .filter((lesson) => lesson.published)
    .map((lesson) => lesson.number);
  const number = LessonNumber.make(Math.max(0, ...published) + 1);
  if (number > 1 && Option.isNone(request.warmup)) return yield* new WarmupRequiredException();
  const proposal = new LessonProposal({
    number,
    title: request.title,
    objective: request.objective,
    duration: request.duration,
    warmup: request.warmup,
  });
  const saved = yield* dojos.update(request.dojoId, (dojo) => dojo.propose(proposal));
  if (Option.isNone(saved)) return yield* new DojoNotFoundException();
  yield* clientEvents.publish("dojo", {
    _tag: "LessonProposed",
    dojoId: request.dojoId,
    number,
  } satisfies Api.LessonProposedDto);
  return proposal;
});
