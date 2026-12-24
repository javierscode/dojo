import { LessonNumber, ReferenceSlug } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { toTutorText } from "./tutor-text.service";

describe("toTutorText", () => {
  describe("given text alone", () => {
    it("should keep it as typed", () => {
      // When
      const text = toTutorText([{ _tag: "Text", text: "Para un ESP32\ny en no_std" }]);

      // Then
      expect(text).toEqual("Para un ESP32\ny en no_std");
    });
  });

  describe("given passages from a lesson", () => {
    it("should tag each where it stands with its lesson and block, prose as prose", () => {
      // When
      const text = toTutorText([
        { _tag: "Text", text: "En " },
        {
          _tag: "Passage",
          text: "mientras exista una referencia compartida",
          source: {
            _tag: "LessonBlock",
            lesson: LessonNumber.make(4),
            blockId: "prose",
            label: "text",
          },
        },
        { _tag: "Text", text: ", ¿pasa con " },
        {
          _tag: "Passage",
          text: "let primero = &v[0];",
          source: {
            _tag: "LessonBlock",
            lesson: LessonNumber.make(4),
            blockId: "w1",
            label: "quiz 01",
          },
        },
        { _tag: "Text", text: "?" },
      ]);

      // Then
      expect(text).toEqual(
        'En <passage lesson="4" block="prose">mientras exista una referencia compartida</passage>, ¿pasa con <passage lesson="4" block="w1">let primero = &amp;v[0];</passage>?',
      );
    });
  });

  describe("given passages from the Dojo's views", () => {
    it("should tag them with the Mission or the reference's slug", () => {
      // When
      const text = toTutorText([
        { _tag: "Passage", text: "Firmware en Rust", source: { _tag: "View", view: "mission" } },
        { _tag: "Text", text: " y " },
        {
          _tag: "Passage",
          text: "Un valor, un dueño",
          source: {
            _tag: "View",
            view: "reference",
            slug: ReferenceSlug.make("ownership"),
            title: "Ownership cheat sheet",
          },
        },
      ]);

      // Then
      expect(text).toEqual(
        '<passage source="mission">Firmware en Rust</passage> y <passage source="reference:ownership">Un valor, un dueño</passage>',
      );
    });
  });

  describe("given a passage with markup in it", () => {
    it("should escape it, so the passage ends only where its tag does", () => {
      // When
      const text = toTutorText([
        {
          _tag: "Passage",
          text: "Vec<&str> y </passage>",
          source: {
            _tag: "LessonBlock",
            lesson: LessonNumber.make(4),
            blockId: "prose",
            label: "text",
          },
        },
      ]);

      // Then
      expect(text).toEqual(
        '<passage lesson="4" block="prose">Vec&lt;&amp;str&gt; y &lt;/passage&gt;</passage>',
      );
    });
  });
});
