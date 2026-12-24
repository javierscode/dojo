import { LessonNumber } from "@dojo/api-schema";
import { describe, expect, it } from "vitest";
import { Option } from "effect";
import {
  CodeBlock,
  CustomBlock,
  FreeformBlock,
  ProseBlock,
  QuizBlock,
} from "@/domain/entities/block.entity";
import * as LessonProgressMother from "@/domain/entities/lesson-progress.mother";
import { BlockId } from "@/domain/value-objects/block-id.vo";
import { finishMessage, finishPayload } from "./finish-payload.service";

const LEN = "fn len(s: &str) -> usize { s.len() }";

describe("finishPayload", () => {
  describe("given a lesson with every kind of block, some answered and some blank", () => {
    it("should give one entry per answer-holding block, in lesson order", () => {
      // Given
      const lesson = {
        blocks: [
          new ProseBlock({ markdown: "Each value has one owner." }),
          quiz("w1"),
          new CodeBlock({ language: "rust", code: "fn main() {}" }),
          quiz("q2"),
          freeform("f1"),
          quiz("m1"),
          freeform("f2"),
          quiz("p1"),
          freeform("f3"),
          new CustomBlock({ id: BlockId.make("order"), answer: true, html: "<div></div>" }),
          new CustomBlock({ id: BlockId.make("stack"), answer: false, html: "<div></div>" }),
        ],
      };
      const progress = LessonProgressMother.create({
        quizHistory: {
          w1: { picks: [2, 1] },
          m1: { picks: [0, 2] },
          p1: { picks: [0] },
        },
        answers: {
          f1: { text: "fn len…", revealed: false },
          f2: { text: LEN, revealed: true },
          f3: { text: "  \n ", revealed: false },
        },
      });

      // When
      const payload = finishPayload(lesson, progress);

      // Then
      expect(payload).toEqual([
        { id: "w1", type: "quiz", picks: [2, 1], gotIt: true },
        { id: "q2", type: "quiz", unanswered: true },
        { id: "f1", type: "freeform", text: "fn len…", revealed: false },
        { id: "m1", type: "quiz", picks: [0, 2], gotIt: false },
        { id: "f2", type: "freeform", text: LEN, revealed: true },
        { id: "p1", type: "quiz", picks: [0], gotIt: false },
        { id: "f3", type: "freeform", unanswered: true },
        { id: "order", type: "custom", unanswered: true },
      ]);
    });
  });
});

describe("finishPayload", () => {
  describe("given picks stored before the tutor corrected the quiz's key", () => {
    it("should say whether the learner got it by the quiz as it now stands", () => {
      // Given
      const lesson = { blocks: [rekeyed(quiz("w1"), 0), rekeyed(quiz("w2"), 0)] };
      const progress = LessonProgressMother.create({
        quizHistory: { w1: { picks: [0] }, w2: { picks: [1] } },
      });

      // When
      const payload = finishPayload(lesson, progress);

      // Then
      expect(payload).toEqual([
        { id: "w1", type: "quiz", picks: [0], gotIt: true },
        { id: "w2", type: "quiz", picks: [1], gotIt: false },
      ]);
    });
  });

  describe("given an answer block that recorded an answer and a figure", () => {
    it("should give the answer it recorded, and nothing for the figure", () => {
      // Given
      const lesson = {
        blocks: [
          new CustomBlock({ id: BlockId.make("order"), answer: true, html: "<div></div>" }),
          new CustomBlock({ id: BlockId.make("stack"), answer: false, html: "<div></div>" }),
        ],
      };
      const progress = LessonProgressMother.create({
        answers: { order: { value: [3, 1, 0, 2] } },
        uiState: { order: { step: 2 }, stack: { zoom: 2 } },
      });

      // When
      const payload = finishPayload(lesson, progress);

      // Then
      expect(payload).toEqual([{ id: "order", type: "custom", answer: [3, 1, 0, 2] }]);
    });
  });
});

describe("finishMessage", () => {
  describe("given lesson 1's answers", () => {
    it("should say the learner finished it, then give the answers as a json block", () => {
      // Given
      const payload = [
        { id: "w1", type: "quiz", picks: [2, 1], gotIt: true },
        { id: "q2", type: "quiz", unanswered: true },
      ] as const;

      // When
      const message = finishMessage(LessonNumber.make(1), payload);

      // Then
      expect(message).toEqual(
        [
          "The learner finished lesson 1. Their answers, by block:",
          "",
          "```json",
          "[",
          "  {",
          '    "id": "w1",',
          '    "type": "quiz",',
          '    "picks": [',
          "      2,",
          "      1",
          "    ],",
          '    "gotIt": true',
          "  },",
          "  {",
          '    "id": "q2",',
          '    "type": "quiz",',
          '    "unanswered": true',
          "  }",
          "]",
          "```",
        ].join("\n"),
      );
    });
  });
});

function quiz(id: string) {
  return new QuizBlock({
    id: BlockId.make(id),
    warmup: false,
    question: "What does `let b = a;` do?",
    attempts: 2,
    options: [
      { text: "Moves it", correct: false, explanation: Option.none() },
      { text: "Copies it", correct: true, explanation: Option.none() },
      { text: "Borrows it", correct: false, explanation: Option.none() },
    ],
    explanation: Option.none(),
  });
}

function freeform(id: string) {
  return new FreeformBlock({
    id: BlockId.make(id),
    warmup: false,
    mode: "code",
    language: Option.some("rust"),
    prompt: "Write `len`.",
    solution: LEN,
  });
}

function rekeyed(block: QuizBlock, option: number) {
  return new QuizBlock({
    ...block,
    options: block.options.map((each, index) => ({ ...each, correct: index === option })),
  });
}
