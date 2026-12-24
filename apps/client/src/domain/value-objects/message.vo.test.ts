import { LessonNumber, ReferenceSlug } from "@dojo/api-schema";
import { describe, expect, it } from "vitest";
import { type PassageSource, passageOf, sourceLabel, tokenLabel } from "./message.vo";

const PROSE: PassageSource = {
  _tag: "LessonBlock",
  lesson: LessonNumber.make(4),
  blockId: "prose",
  label: "text",
};

const QUIZ: PassageSource = {
  _tag: "LessonBlock",
  lesson: LessonNumber.make(4),
  blockId: "w1",
  label: "quiz 01",
};

describe("passageOf", () => {
  describe("given a selection across lines", () => {
    it("should keep its line breaks and indentation, without trailing whitespace or runs of blank lines", () => {
      // When
      const passage = passageOf(
        "\n\ndef total(xs):  \n    s = 0\n\n\n\n    for x in xs:\n\ts += x\t\n",
        PROSE,
      );

      // Then
      expect(passage).toEqual({
        _tag: "Passage",
        text: "def total(xs):\n    s = 0\n\n    for x in xs:\n\ts += x",
        source: PROSE,
      });
    });
  });

  describe("given a selection longer than 2000 characters", () => {
    it("should cap it at its first 2000 characters, plus an ellipsis", () => {
      // Given
      const selection = "abcdefghij".repeat(201);

      // When
      const passage = passageOf(selection, PROSE);

      // Then
      expect(passage).toEqual({
        _tag: "Passage",
        text: `${"abcdefghij".repeat(200)}…`,
        source: PROSE,
      });
    });
  });

  describe("given a selection of 2000 characters", () => {
    it("should keep it whole", () => {
      // Given
      const selection = "abcdefghij".repeat(200);

      // When
      const passage = passageOf(selection, PROSE);

      // Then
      expect(passage).toEqual({ _tag: "Passage", text: selection, source: PROSE });
    });
  });

  describe("given a selection of only whitespace", () => {
    it("should give no passage", () => {
      // When
      const passage = passageOf(" \n\t ", PROSE);

      // Then
      expect(passage).toEqual(null);
    });
  });
});

describe("tokenLabel", () => {
  describe("given a passage longer than 28 characters", () => {
    it("should show its first 28 characters, plus an ellipsis", () => {
      // When
      const label = tokenLabel({
        _tag: "Passage",
        text: "Por eso push pide &mut self: mientras exista…",
        source: PROSE,
      });

      // Then
      expect(label).toEqual("Por eso push pide &mut self:…");
    });
  });

  describe("given a passage across lines", () => {
    it("should show it on one line", () => {
      // When
      const label = tokenLabel({ _tag: "Passage", text: "  fn main() {\n    a\n}", source: PROSE });

      // Then
      expect(label).toEqual("fn main() { a }");
    });
  });

  describe("given a passage of 28 characters or fewer", () => {
    it("should show it whole", () => {
      // When
      const label = tokenLabel({ _tag: "Passage", text: "let primero = &v[0];", source: QUIZ });

      // Then
      expect(label).toEqual("let primero = &v[0];");
    });
  });
});

describe("sourceLabel", () => {
  it.each([
    { name: "a quiz", source: QUIZ, label: "Lesson 4, quiz 01" },
    { name: "prose", source: PROSE, label: "Lesson 4, text" },
    { name: "the Mission", source: { _tag: "View", view: "mission" }, label: "Mission" },
    {
      name: "a reference",
      source: {
        _tag: "View",
        view: "reference",
        slug: ReferenceSlug.make("ownership"),
        title: "Ownership cheat sheet",
      },
      label: "Reference: Ownership cheat sheet",
    },
  ] satisfies ReadonlyArray<{ name: string; source: PassageSource; label: string }>)(
    "should name $name as $label",
    ({ source, label }) => {
      // When
      const named = sourceLabel(source);

      // Then
      expect(named).toEqual(label);
    },
  );
});
