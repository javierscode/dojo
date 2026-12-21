import { describe, expect, it } from "@effect/vitest";
import { Effect, Schema } from "effect";
import { Message } from "./message.vo";

const QUIZ = { _tag: "LessonBlock", lesson: 4, blockId: "w1", label: "quiz 01" };

describe("Message", () => {
  describe("given segments with something to say", () => {
    it.effect.each([
      { name: "text alone", input: [{ _tag: "Text", text: "Para un ESP32" }] },
      {
        name: "text around a passage",
        input: [
          { _tag: "Text", text: "¿Por qué " },
          { _tag: "Passage", text: "let b = a; mueve el String", source: QUIZ },
          { _tag: "Text", text: " falla?" },
        ],
      },
      {
        name: "a passage alone",
        input: [{ _tag: "Passage", text: "let primero = &v[0];", source: QUIZ }],
      },
      {
        name: "passages from the Mission and a reference",
        input: [
          { _tag: "Passage", text: "Firmware en Rust", source: { _tag: "View", view: "mission" } },
          { _tag: "Text", text: " " },
          {
            _tag: "Passage",
            text: "Un valor, un dueño",
            source: {
              _tag: "View",
              view: "reference",
              slug: "ownership",
              title: "Ownership cheat sheet",
            },
          },
        ],
      },
    ])("should decode $name unchanged", ({ input }) =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(Message);

        // When
        const message = yield* decode(input);

        // Then
        expect(message).toEqual(input);
      }),
    );
  });

  describe("given segments with nothing to say", () => {
    it.effect.each([
      { name: "no segments", input: [] },
      { name: "blank text", input: [{ _tag: "Text", text: "  \n " }] },
      { name: "a blank passage", input: [{ _tag: "Passage", text: "  ", source: QUIZ }] },
    ])("should fail to decode $name", ({ input }) =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(Message);

        // When
        const error = yield* Effect.flip(decode(input));

        // Then
        expect(error._tag).toEqual("SchemaError");
      }),
    );
  });

  describe("given a passage from nowhere the learner reads", () => {
    it.effect.each([
      {
        name: "lesson 0",
        source: { _tag: "LessonBlock", lesson: 0, blockId: "w1", label: "quiz 01" },
      },
      {
        name: "a block id with a path",
        source: { _tag: "LessonBlock", lesson: 4, blockId: "../w1", label: "quiz 01" },
      },
      { name: "an unknown view", source: { _tag: "View", view: "records" } },
      {
        name: "a reference slug with a path",
        source: { _tag: "View", view: "reference", slug: "../notes", title: "Notes" },
      },
    ])("should fail to decode one from $name", ({ source }) =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(Message);

        // When
        const error = yield* Effect.flip(decode([{ _tag: "Passage", text: "Hola", source }]));

        // Then
        expect(error._tag).toEqual("SchemaError");
      }),
    );
  });
});
