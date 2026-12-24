import { describe, expect, it } from "@effect/vitest";
import { DateTime, Option } from "effect";
import * as LessonProgressMother from "@/domain/entities/lesson-progress.mother";
import { phase } from "./phase.service";

describe("phase", () => {
  describe("given a live session that published no lesson", () => {
    it("should be planning", () => {
      // Given
      const input = { liveSessionLesson: Option.none() };

      // When
      const result = phase(input);

      // Then
      expect(result).toEqual("planning");
    });
  });

  describe("given the live session's lesson published and not finished", () => {
    it("should be studying", () => {
      // Given
      const input = { liveSessionLesson: Option.some(LessonProgressMother.create()) };

      // When
      const result = phase(input);

      // Then
      expect(result).toEqual("studying");
    });
  });

  describe("given the live session's lesson finished without feedback", () => {
    it("should be reviewing", () => {
      // Given
      const input = {
        liveSessionLesson: Option.some(LessonProgressMother.create({ finished: true })),
      };

      // When
      const result = phase(input);

      // Then
      expect(result).toEqual("reviewing");
    });
  });

  describe("given the live session's lesson finished with feedback", () => {
    it("should be ready", () => {
      // Given
      const input = {
        liveSessionLesson: Option.some(
          LessonProgressMother.create({
            finished: true,
            feedback: Option.some({
              items: {},
              givenAt: DateTime.makeUnsafe("2026-12-21T10:00:00Z"),
            }),
          }),
        ),
      };

      // When
      const result = phase(input);

      // Then
      expect(result).toEqual("ready");
    });
  });
});
