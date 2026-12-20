import { describe, expect, it } from "@effect/vitest";
import { QueuedMessageId } from "../../value-objects/queued-message-id.vo";
import {
  applyToConversation,
  type Conversation,
  type ConversationEvent,
  type TranscriptDto,
} from "./transcript.dto";

const ASKED: TranscriptDto["items"] = [{ kind: "message", role: "tutor", text: "Hola" }];

describe("applyToConversation", () => {
  describe("given an event that holds no item", () => {
    it.each(["SessionStarted", "TurnChanged"] as const)(
      "should keep the same conversation on %s",
      (tag) => {
        // Given
        const event =
          tag === "TurnChanged" ? { _tag: tag, turn: "learner" as const } : { _tag: tag };

        const before: Conversation = { items: ASKED, queued: [] };

        // When
        const after = applyToConversation(before, event);

        // Then
        expect(after).toBe(before);
      },
    );
  });

  describe("given a learner's message", () => {
    it("should append it", () => {
      // Given
      const event = { _tag: "LearnerMessage" as const, text: "Para un ESP32" };

      // When
      const items = itemsAfter(ASKED, event);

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
      const items = itemsAfter(ASKED, event);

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
      const items = itemsAfter(before, event);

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
      const items = itemsAfter(ASKED, event);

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
      const items = itemsAfter(before, event);

      // Then
      expect(items).toEqual([
        { kind: "activity", id: "t1", label: "Mission saved", status: "done" },
        { kind: "message", role: "tutor", text: "Listo." },
      ]);
    });
  });

  describe("given a message queued while the tutor works", () => {
    it("should hold it in the queue, out of the items", () => {
      // Given
      const event = { _tag: "MessageQueued" as const, id: A, text: "Y en no_std?" };

      // When
      const after = applyToConversation({ items: ASKED, queued: [] }, event);

      // Then
      expect(after).toEqual({ items: ASKED, queued: [{ id: A, text: "Y en no_std?" }] });
    });
  });

  describe("given a queued message that went", () => {
    it("should move it from the queue to the learner's messages", () => {
      // Given
      const before: Conversation = {
        items: ASKED,
        queued: [
          { id: A, text: "a" },
          { id: B, text: "b" },
        ],
      };

      // When
      const after = applyToConversation(before, { _tag: "QueuedMessageSent", id: A });

      // Then
      expect(after).toEqual({
        items: [
          { kind: "message", role: "tutor", text: "Hola" },
          { kind: "message", role: "learner", text: "a" },
        ],
        queued: [{ id: B, text: "b" }],
      });
    });
  });

  describe("given a queued message deleted", () => {
    it("should drop it from the queue", () => {
      // Given
      const before: Conversation = {
        items: ASKED,
        queued: [
          { id: A, text: "a" },
          { id: B, text: "b" },
        ],
      };

      // When
      const after = applyToConversation(before, { _tag: "QueuedMessageDeleted", id: A });

      // Then
      expect(after).toEqual({ items: ASKED, queued: [{ id: B, text: "b" }] });
    });
  });

  describe("given a turn Dojo stopped when it quit", () => {
    it("should append where it stopped", () => {
      // Given
      const event = { _tag: "TurnEnded" as const, reason: "stopped-on-quit" as const };

      // When
      const items = itemsAfter(ASKED, event);

      // Then
      expect(items).toEqual([
        { kind: "message", role: "tutor", text: "Hola" },
        { kind: "stopped-on-quit" },
      ]);
    });
  });

  describe("given an event for a message no longer queued", () => {
    it.each(["QueuedMessageSent", "QueuedMessageDeleted"] as const)(
      "should keep the same conversation on %s",
      (tag) => {
        // Given
        const before: Conversation = { items: ASKED, queued: [{ id: B, text: "b" }] };

        // When
        const after = applyToConversation(before, { _tag: tag, id: A });

        // Then
        expect(after).toBe(before);
      },
    );
  });
});

const A = QueuedMessageId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");
const B = QueuedMessageId.make("1f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

// The items after `event`, for events that touch nothing else.
function itemsAfter(items: TranscriptDto["items"], event: ConversationEvent) {
  return applyToConversation({ items, queued: [] }, event).items;
}
