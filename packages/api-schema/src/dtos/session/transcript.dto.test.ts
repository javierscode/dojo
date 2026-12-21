import { describe, expect, it } from "@effect/vitest";
import { LessonNumber } from "../../value-objects/lesson-number.vo";
import { QueuedMessageId } from "../../value-objects/queued-message-id.vo";
import {
  applyToConversation,
  NO_CONVERSATION,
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

        const before: Conversation = { items: ASKED, queued: [], tutorWriting: false };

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
      const event = {
        _tag: "LearnerMessage" as const,
        segments: [{ _tag: "Text" as const, text: "Para un ESP32" }],
      };

      // When
      const items = itemsAfter(ASKED, event);

      // Then
      expect(items).toEqual([
        { kind: "message", role: "tutor", text: "Hola" },
        { kind: "message", role: "learner", segments: [{ _tag: "Text", text: "Para un ESP32" }] },
      ]);
    });
  });

  describe("given a tutor's delta after the message the tutor is writing", () => {
    it("should extend that message", () => {
      // Given
      const event = { _tag: "TutorTextDelta" as const, text: ", ¿para qué?" };

      // When
      const { items } = applyToConversation(
        { items: ASKED, queued: [], tutorWriting: true },
        event,
      );

      // Then
      expect(items).toEqual([{ kind: "message", role: "tutor", text: "Hola, ¿para qué?" }]);
    });
  });

  describe("given the tutor's deltas in one turn", () => {
    it("should write them as one message", () => {
      // Given
      const events: ReadonlyArray<ConversationEvent> = [
        { _tag: "TurnChanged", turn: "tutor" },
        { _tag: "SessionStarted" },
        { _tag: "TutorTextDelta", text: "Hola" },
        { _tag: "TutorTextDelta", text: ", ¿para qué?" },
      ];

      // When
      const { items } = fold(events);

      // Then
      expect(items).toEqual([{ kind: "message", role: "tutor", text: "Hola, ¿para qué?" }]);
    });
  });

  describe("given a new turn that the tutor starts with no learner's message since its last", () => {
    it("should start a new tutor message", () => {
      // Given
      const events: ReadonlyArray<ConversationEvent> = [
        { _tag: "TutorTextDelta", text: "Noted." },
        { _tag: "TurnChanged", turn: "learner" },
        { _tag: "TurnChanged", turn: "tutor" },
        { _tag: "TutorTextDelta", text: "Your records say shaping is next." },
      ];

      // When
      const { items } = fold(events);

      // Then
      expect(items).toEqual([
        { kind: "message", role: "tutor", text: "Noted." },
        { kind: "message", role: "tutor", text: "Your records say shaping is next." },
      ]);
    });
  });

  describe("given a session that starts after the tutor's message", () => {
    it("should start a new tutor message", () => {
      // Given
      const events: ReadonlyArray<ConversationEvent> = [
        { _tag: "TutorTextDelta", text: "Noted." },
        { _tag: "SessionStarted" },
        { _tag: "TutorTextDelta", text: "Your records say shaping is next." },
      ];

      // When
      const { items } = fold(events);

      // Then
      expect(items).toEqual([
        { kind: "message", role: "tutor", text: "Noted." },
        { kind: "message", role: "tutor", text: "Your records say shaping is next." },
      ]);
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
      const event = {
        _tag: "MessageQueued" as const,
        id: A,
        segments: [{ _tag: "Text" as const, text: "Y en no_std?" }],
        from: "learner" as const,
        lessonFinished: null,
      };

      // When
      const after = applyToConversation({ items: ASKED, queued: [], tutorWriting: false }, event);

      // Then
      expect(after).toEqual({
        items: ASKED,
        queued: [
          {
            id: A,
            segments: [{ _tag: "Text", text: "Y en no_std?" }],
            from: "learner",
            lessonFinished: null,
          },
        ],
        tutorWriting: false,
      });
    });
  });

  describe("given a queued message that went", () => {
    it("should move it from the queue to the learner's messages", () => {
      // Given
      const before: Conversation = {
        items: ASKED,
        queued: [learnerQueued(A, "a"), learnerQueued(B, "b")],
        tutorWriting: false,
      };

      // When
      const after = applyToConversation(before, { _tag: "QueuedMessageSent", id: A });

      // Then
      expect(after).toEqual({
        items: [
          { kind: "message", role: "tutor", text: "Hola" },
          { kind: "message", role: "learner", segments: [{ _tag: "Text", text: "a" }] },
        ],
        queued: [learnerQueued(B, "b")],
        tutorWriting: false,
      });
    });
  });

  describe("given the app's message that the learner finished a lesson", () => {
    it("should append it as an event naming the lesson", () => {
      // Given
      const event = { _tag: "LessonFinished" as const, number: LessonNumber.make(3) };

      // When
      const items = itemsAfter(ASKED, event);

      // Then
      expect(items).toEqual([
        { kind: "message", role: "tutor", text: "Hola" },
        { kind: "event", text: "Lesson 3 finished" },
      ]);
    });
  });

  describe("given the app's queued message that the learner finished a lesson, once it went", () => {
    it("should move it from the queue to an event naming the lesson", () => {
      // Given
      const before: Conversation = {
        items: ASKED,
        queued: [
          {
            id: A,
            segments: [
              { _tag: "Text", text: "The learner finished lesson 3. Their answers, by block:" },
            ],
            from: "app",
            lessonFinished: LessonNumber.make(3),
          },
        ],
        tutorWriting: false,
      };

      // When
      const after = applyToConversation(before, { _tag: "QueuedMessageSent", id: A });

      // Then
      expect(after).toEqual({
        items: [
          { kind: "message", role: "tutor", text: "Hola" },
          { kind: "event", text: "Lesson 3 finished" },
        ],
        queued: [],
        tutorWriting: false,
      });
    });
  });

  describe("given a queued message deleted", () => {
    it("should drop it from the queue", () => {
      // Given
      const before: Conversation = {
        items: ASKED,
        queued: [learnerQueued(A, "a"), learnerQueued(B, "b")],
        tutorWriting: false,
      };

      // When
      const after = applyToConversation(before, { _tag: "QueuedMessageDeleted", id: A });

      // Then
      expect(after).toEqual({ items: ASKED, queued: [learnerQueued(B, "b")], tutorWriting: false });
    });
  });

  describe("given the turn handed back while a tool still runs", () => {
    it("should mark that tool failed, leaving the ones that ended", () => {
      // Given
      const before: TranscriptDto["items"] = [
        { kind: "activity", id: "t1", label: "Mission saved", status: "done" },
        { kind: "activity", id: "t2", label: "Searching the web", status: "running" },
      ];

      // When
      const items = itemsAfter(before, { _tag: "TurnChanged", turn: "learner" });

      // Then
      expect(items).toEqual([
        { kind: "activity", id: "t1", label: "Mission saved", status: "done" },
        { kind: "activity", id: "t2", label: "Searching the web", status: "failed" },
      ]);
    });
  });

  describe("given the turn going to the tutor while a tool still runs", () => {
    it("should keep the same conversation", () => {
      // Given
      const before: Conversation = {
        items: [{ kind: "activity", id: "t1", label: "Searching the web", status: "running" }],
        queued: [],
        tutorWriting: false,
      };

      // When
      const after = applyToConversation(before, { _tag: "TurnChanged", turn: "tutor" });

      // Then
      expect(after).toBe(before);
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
        const before: Conversation = {
          items: ASKED,
          queued: [learnerQueued(B, "b")],
          tutorWriting: false,
        };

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

function learnerQueued(id: QueuedMessageId, text: string): Conversation["queued"][number] {
  return { id, segments: [{ _tag: "Text", text }], from: "learner", lessonFinished: null };
}

// The items after `event`, for events that touch nothing else.
function itemsAfter(items: TranscriptDto["items"], event: ConversationEvent) {
  return applyToConversation({ items, queued: [], tutorWriting: false }, event).items;
}

// The conversation main and the client read from `events`, from the Dojo's first.
function fold(events: ReadonlyArray<ConversationEvent>): Conversation {
  return events.reduce(applyToConversation, NO_CONVERSATION);
}
