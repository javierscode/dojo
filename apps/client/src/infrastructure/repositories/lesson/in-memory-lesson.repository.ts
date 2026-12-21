import type { DojoId } from "@dojo/api-schema";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Ref from "effect/Ref";
import type { Lesson, QuizBlock, QuizReveal } from "../../../domain/entities/lesson.entity";
import type { LessonSummary } from "../../../domain/entities/lesson-summary.entity";
import type { QuizResult } from "../../../domain/entities/quiz-result.entity";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { LessonNotFoundException } from "../../../domain/exceptions/lesson-not-found.exception";
import { LessonRepository } from "../../../domain/repositories/lesson.repository";

/**
 * Each Dojo's lessons as main lists them, its published lessons in full, and what main reveals of
 * each quiz by block id once it is over; a Dojo absent from a map has none.
 */
export class InMemoryLessonStore extends Context.Service<
  InMemoryLessonStore,
  {
    readonly lessons: Ref.Ref<ReadonlyMap<DojoId, ReadonlyArray<LessonSummary>>>;
    readonly published: Ref.Ref<ReadonlyMap<DojoId, ReadonlyArray<Lesson>>>;
    readonly quizKeys: Ref.Ref<ReadonlyMap<DojoId, ReadonlyMap<string, QuizReveal>>>;
  }
>()("client/infrastructure/repositories/lesson/InMemoryLessonStore") {}

const storeLayer = Layer.effect(
  InMemoryLessonStore,
  Effect.all({
    lessons: Ref.make<ReadonlyMap<DojoId, ReadonlyArray<LessonSummary>>>(new Map()),
    published: Ref.make<ReadonlyMap<DojoId, ReadonlyArray<Lesson>>>(new Map()),
    quizKeys: Ref.make<ReadonlyMap<DojoId, ReadonlyMap<string, QuizReveal>>>(new Map()),
  }).pipe(Effect.map(InMemoryLessonStore.of)),
);

export const layer = Layer.effect(
  LessonRepository,
  Effect.gen(function* () {
    const store = yield* InMemoryLessonStore;
    return LessonRepository.of({
      list: (dojoId) => Effect.map(Ref.get(store.lessons), (lessons) => lessons.get(dojoId) ?? []),
      get: (dojoId, number) =>
        Effect.flatMap(Ref.get(store.published), (published) => {
          const lesson = published.get(dojoId)?.find((candidate) => candidate.number === number);
          return lesson === undefined
            ? Effect.fail(new LessonNotFoundException())
            : Effect.succeed(lesson);
        }),
      answerQuiz: ({ dojoId, number, blockId, option }) =>
        Effect.gen(function* () {
          const lessons = (yield* Ref.get(store.published)).get(dojoId) ?? [];
          const lesson = lessons.find((candidate) => candidate.number === number);
          const quiz = lesson?.blocks.find(
            (block): block is QuizBlock => block._tag === "Quiz" && block.id === blockId,
          );
          const key = (yield* Ref.get(store.quizKeys)).get(dojoId)?.get(blockId);
          if (lesson === undefined || quiz === undefined || key === undefined)
            return yield* refused(`No quiz ${blockId} in lesson ${number}`);
          if (quiz.reveal !== null) return yield* refused(`Quiz ${blockId} is over`);
          if (quiz.picks.includes(option)) return yield* refused(`Option ${option} already picked`);
          const picks = [...quiz.picks, option];
          const correct = option === key.correctOption;
          const attemptsLeft =
            quiz.attempts - picks.filter((pick) => pick !== key.correctOption).length;
          const reveal = correct || attemptsLeft === 0 ? key : null;
          const answered: QuizBlock = { ...quiz, picks, reveal };
          yield* Ref.update(store.published, (published) =>
            new Map(published).set(
              dojoId,
              lessons.map((candidate) =>
                candidate === lesson
                  ? {
                      ...lesson,
                      blocks: lesson.blocks.map((block) => (block === quiz ? answered : block)),
                    }
                  : candidate,
              ),
            ),
          );
          return { correct, attemptsLeft, reveal } satisfies QuizResult;
        }),
    });
  }),
).pipe(Layer.provideMerge(storeLayer));

// Main refuses such a pick with a 4xx the adapter doesn't map, so it fails as infrastructure.
function refused(reason: string) {
  return Effect.fail(new InfrastructureException({ cause: new Error(reason) }));
}
