import type * as Api from "@dojo/api-schema";
import { type DojoId, LessonNumber } from "@dojo/api-schema";
import { Effect, Option } from "effect";
import { LessonProposal } from "../../../domain/entities/lesson-proposal.entity";
import { ClientEventRepository } from "../../../domain/repositories/client-event.repository";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { LessonFileRepository } from "../../../domain/repositories/lesson-file.repository";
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
 * Keeps the tutor's proposal for the Dojo's next lesson, numbered after the last on disk,
 * replacing any before it, and tells the client.
 */
export const proposeLesson = Effect.fn("proposeLesson")(function* (request: ProposeLessonRequest) {
  const dojos = yield* DojoRepository;
  const lessons = yield* LessonFileRepository;
  const clientEvents = yield* ClientEventRepository;
  const number = LessonNumber.make(
    Math.max(0, ...(yield* lessons.list(request.dojoId)).map((lesson) => lesson.number)) + 1,
  );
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
