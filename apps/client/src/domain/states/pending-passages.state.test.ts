import { LessonNumber } from "@dojo/api-schema";
import { describe, expect, it } from "vitest";
import type { PassageSegment } from "@/domain/value-objects/message.vo";
import {
  ask,
  inserted,
  noPendingPassages,
  type PendingPassages,
  removed,
  sent,
} from "./pending-passages.state";

const BORROW: PassageSegment = {
  _tag: "Passage",
  text: "mientras exista una referencia compartida",
  source: { _tag: "LessonBlock", lesson: LessonNumber.make(4), blockId: "prose", label: "text" },
};

const FIRST: PassageSegment = {
  _tag: "Passage",
  text: "let primero = &v[0];",
  source: { _tag: "LessonBlock", lesson: LessonNumber.make(4), blockId: "w1", label: "quiz 01" },
};

describe("PendingPassages", () => {
  describe("given no passage", () => {
    it("should hold the one asked about until the composer takes it", () => {
      // When
      const next = ask("p1", BORROW)(noPendingPassages);

      // Then
      expect(next).toEqual([{ status: "asked", id: "p1", passage: BORROW }]);
    });

    it("should ignore a send", () => {
      // When
      const next = sent(noPendingPassages);

      // Then
      expect(next).toBe(noPendingPassages);
    });
  });

  describe("given a passage in the composer", () => {
    const state: PendingPassages = [{ status: "inserted", id: "p1", passage: BORROW }];

    it("should queue the next one asked about after it", () => {
      // When
      const next = ask("p2", FIRST)(state);

      // Then
      expect(next).toEqual([
        { status: "inserted", id: "p1", passage: BORROW },
        { status: "asked", id: "p2", passage: FIRST },
      ]);
    });

    it("should drop it once its token is removed", () => {
      // When
      const next = removed(["p1"])(state);

      // Then
      expect(next).toEqual([]);
    });

    it("should drop it once the message is sent", () => {
      // When
      const next = sent(state);

      // Then
      expect(next).toEqual([]);
    });

    it("should ignore a token removed that it never held", () => {
      // When
      const next = removed(["p9"])(state);

      // Then
      expect(next).toBe(state);
    });
  });

  describe("given a passage asked about", () => {
    const state: PendingPassages = [{ status: "asked", id: "p1", passage: BORROW }];

    it("should mark it in the composer once inserted", () => {
      // When
      const next = inserted("p1")(state);

      // Then
      expect(next).toEqual([{ status: "inserted", id: "p1", passage: BORROW }]);
    });

    it("should keep it through a send, as it was not in the message", () => {
      // When
      const next = sent(state);

      // Then
      expect(next).toBe(state);
    });

    it("should ignore another one inserted", () => {
      // When
      const next = inserted("p9")(state);

      // Then
      expect(next).toBe(state);
    });
  });
});
