import type * as Api from "@dojo/api-schema";
import type { DojoId, Verdict } from "@dojo/api-schema";
import { DateTime, Effect, Option } from "effect";
import type { Block } from "@/domain/entities/block.entity";
import { ClientEventRepository } from "@/domain/repositories/client-event.repository";
import { DojoRepository } from "@/domain/repositories/dojo.repository";
import { LessonProgressRepository } from "@/domain/repositories/lesson-progress.repository";
import { DojoNotFoundException } from "@/application/exceptions/dojo/dojo-not-found.exception";
import { FeedbackBlockNotFoundException } from "@/application/exceptions/lesson/feedback-block-not-found.exception";
import { LessonNotFoundException } from "@/application/exceptions/lesson/lesson-not-found.exception";
import { NoLiveSessionException } from "@/application/exceptions/lesson/no-live-session.exception";
import { NoSessionLessonException } from "@/application/exceptions/lesson/no-session-lesson.exception";
import { readPublishedLesson } from "./get-lesson.use-case";

export type GiveFeedbackRequest = {
  readonly dojoId: DojoId;
  readonly items: ReadonlyArray<{
    readonly blockId: string;
    readonly verdict: Verdict;
    readonly comment: string;
  }>;
};

/**
 * Keeps the tutor's feedback on the lesson the live session published, replacing any it gave
 * before, which moves the Dojo to ready.
 */
export const giveFeedback = Effect.fn("giveFeedback")(function* (request: GiveFeedbackRequest) {
  const dojo = yield* (yield* DojoRepository).get(request.dojoId);
  if (Option.isNone(dojo)) return yield* new DojoNotFoundException();
  if (Option.isNone(dojo.value.liveSession)) return yield* new NoLiveSessionException();
  const sessionId = dojo.value.liveSession.value.id;
  const progress = yield* LessonProgressRepository;
  const published = (yield* progress.list(request.dojoId)).find(
    (lesson) => lesson.sessionId === sessionId && lesson.published,
  );
  if (published === undefined) return yield* new NoSessionLessonException();
  const { number, lesson } = yield* readPublishedLesson({
    dojoId: request.dojoId,
    number: published.number,
  });
  const answerable = new Set(lesson.blocks.flatMap(answerHoldingId));
  const unknown = [
    ...new Set(
      request.items.map((item) => item.blockId).filter((blockId) => !answerable.has(blockId)),
    ),
  ];
  const givenAt = yield* DateTime.now;
  const saved = yield* progress.update(request.dojoId, number, (stored) =>
    Effect.gen(function* () {
      const reviewed = yield* stored.withFeedback({
        items: Object.fromEntries(
          request.items.map((item) => [
            item.blockId,
            { verdict: item.verdict, comment: item.comment },
          ]),
        ),
        givenAt,
      });
      // An unfinished lesson is answered first: no block's feedback fits it yet.
      if (unknown.length > 0)
        return yield* new FeedbackBlockNotFoundException({ number, blockIds: unknown });
      return { progress: reviewed, result: undefined };
    }),
  );
  if (Option.isNone(saved)) return yield* new LessonNotFoundException();
  yield* (yield* ClientEventRepository).publish("dojo", {
    _tag: "FeedbackGiven",
    dojoId: request.dojoId,
    number,
  } satisfies Api.FeedbackGivenDto);
  return { number };
});

function answerHoldingId(block: Block): ReadonlyArray<string> {
  switch (block._tag) {
    case "QuizBlock":
    case "FreeformBlock":
      return [block.id];
    case "CustomBlock":
      return block.answer ? [block.id] : [];
    case "ProseBlock":
    case "CodeBlock":
      return [];
  }
}
