import { describe, expect, it } from "@effect/vitest";
import { applyToTranscriptItems, type TranscriptDto } from "./transcript.dto";

const ASKED: TranscriptDto["items"] = [{ kind: "message", role: "tutor", text: "Hola" }];

describe("applyToTranscriptItems", () => {
  describe("given an event that holds no item", () => {
    it.each(["SessionStarted", "TurnChanged"] as const)(
      "should keep the same items on %s",
      (tag) => {
        // Given
        const event =
          tag === "TurnChanged" ? { _tag: tag, turn: "learner" as const } : { _tag: tag };

        // When
        const items = applyToTranscriptItems(ASKED, event);

        // Then
        expect(items).toBe(ASKED);
      },
    );
  });

  describe("given a learner's message", () => {
    it("should append it", () => {
      // Given
      const event = { _tag: "LearnerMessage" as const, text: "Para un ESP32" };

      // When
      const items = applyToTranscriptItems(ASKED, event);

      // Then
      expect(items).toEqual([
        { kind: "message", role: "tutor", text: "Hola" },
        { kind: "message", role: "learner", text: "Para un ESP32" },
      ]);
    });
  });

  describe("given a tutor's delta after the tutor's message", () => {
    it("should extend that message", () => {
      // Given
      const event = { _tag: "TutorTextDelta" as const, text: ", ¿para qué?" };

      // When
      const items = applyToTranscriptItems(ASKED, event);

      // Then
      expect(items).toEqual([{ kind: "message", role: "tutor", text: "Hola, ¿para qué?" }]);
    });
  });

  describe("given a tutor's delta after anything else", () => {
    it("should start a new tutor message", () => {
      // Given
      const before: TranscriptDto["items"] = [
        { kind: "message", role: "tutor", text: "Busco guías." },
        { kind: "activity", id: "t1", label: "Searched the web", status: "done" },
      ];
      const event = { _tag: "TutorTextDelta" as const, text: "Encontré cinco." };

      // When
      const items = applyToTranscriptItems(before, event);

      // Then
      expect(items).toEqual([
        ...before,
        { kind: "message", role: "tutor", text: "Encontré cinco." },
      ]);
    });
  });

  describe("given a tool's first event", () => {
    it("should append its line", () => {
      // Given
      const event = {
        _tag: "ToolActivityChanged" as const,
        id: "t1",
        label: "Searched the web",
        status: "running" as const,
      };

      // When
      const items = applyToTranscriptItems(ASKED, event);

      // Then
      expect(items).toEqual([
        { kind: "message", role: "tutor", text: "Hola" },
        { kind: "activity", id: "t1", label: "Searched the web", status: "running" },
      ]);
    });
  });

  describe("given a tool's later event", () => {
    it("should replace its line where it stands", () => {
      // Given
      const before: TranscriptDto["items"] = [
        { kind: "activity", id: "t1", label: "Saving your mission", status: "running" },
        { kind: "message", role: "tutor", text: "Listo." },
      ];
      const event = {
        _tag: "ToolActivityChanged" as const,
        id: "t1",
        label: "Mission saved",
        status: "done" as const,
      };

      // When
      const items = applyToTranscriptItems(before, event);

      // Then
      expect(items).toEqual([
        { kind: "activity", id: "t1", label: "Mission saved", status: "done" },
        { kind: "message", role: "tutor", text: "Listo." },
      ]);
    });
  });
});
