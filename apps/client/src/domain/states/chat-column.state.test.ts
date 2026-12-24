import { describe, expect, it } from "vitest";
import { type ChatColumnState, navigated, showsLiveOn, summoned } from "./chat-column.state";

const LESSON_1 = "/dojos/rust/lessons/1/";

const MISSION = "/dojos/rust/mission/";

describe("ChatColumnState", () => {
  describe("given the column following lesson 1", () => {
    it("should show the live session there once summoned, counting the summon", () => {
      // Given
      const state: ChatColumnState = { status: "following", page: LESSON_1, summons: 0 };

      // When
      const next = summoned(state);

      // Then
      expect({ next, live: showsLiveOn(next, LESSON_1) }).toEqual({
        next: { status: "live", page: LESSON_1, summons: 1 },
        live: true,
      });
    });

    it("should follow the next page the learner opens", () => {
      // Given
      const state: ChatColumnState = { status: "following", page: LESSON_1, summons: 0 };

      // When
      const next = navigated(MISSION)(state);

      // Then
      expect(next).toEqual({ status: "following", page: MISSION, summons: 0 });
    });
  });

  describe("given the live session summoned on lesson 1", () => {
    it("should count another summon, staying live", () => {
      // Given
      const state: ChatColumnState = { status: "live", page: LESSON_1, summons: 1 };

      // When
      const next = summoned(state);

      // Then
      expect(next).toEqual({ status: "live", page: LESSON_1, summons: 2 });
    });

    it("should follow the centre again once the learner opens another page", () => {
      // Given
      const state: ChatColumnState = { status: "live", page: LESSON_1, summons: 1 };

      // When
      const next = navigated(MISSION)(state);

      // Then
      expect({ next, live: showsLiveOn(next, LESSON_1) }).toEqual({
        next: { status: "following", page: MISSION, summons: 1 },
        live: false,
      });
    });

    it("should ignore landing on lesson 1 again", () => {
      // Given
      const state: ChatColumnState = { status: "live", page: LESSON_1, summons: 1 };

      // When
      const next = navigated(LESSON_1)(state);

      // Then
      expect(next).toBe(state);
    });

    it("should not show the live session on another page before it follows it", () => {
      // Given
      const state: ChatColumnState = { status: "live", page: LESSON_1, summons: 1 };

      // When
      const live = showsLiveOn(state, MISSION);

      // Then
      expect(live).toEqual(false);
    });
  });
});
