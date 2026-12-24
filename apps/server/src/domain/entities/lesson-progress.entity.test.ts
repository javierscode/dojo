import { LessonNumber } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Effect } from "effect";
import { LessonFinishedException } from "../exceptions/lesson-finished.exception";
import * as LessonProgressMother from "./lesson-progress.mother";

describe("LessonProgress", () => {
  describe("given a published lesson with answers", () => {
    it.effect("should republish it keeping what its remaining blocks hold", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create({
          answers: { w1: { picks: [0] }, f1: { text: "s.len()" } },
          uiState: { w1: { open: true }, order: { tab: 2 } },
          quizHistory: { w1: { picks: [0], outcome: "got-it" } },
        });

        // When
        const republished = yield* progress.republish("ownership-and-borrowing", new Set(["w1"]));

        // Then
        expect(republished).toEqual(
          LessonProgressMother.create({
            slug: "ownership-and-borrowing",
            answers: { w1: { picks: [0] } },
            uiState: { w1: { open: true } },
            quizHistory: { w1: { picks: [0], outcome: "got-it" } },
          }),
        );
      }),
    );
  });

  describe("given a finished lesson", () => {
    it.effect("should fail to republish it", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create({ finished: true });

        // When
        const error = yield* Effect.flip(progress.republish("ownership", new Set(["w1"])));

        // Then
        expect(error).toEqual(new LessonFinishedException({ number: LessonNumber.make(1) }));
      }),
    );
  });
});
