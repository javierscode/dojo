import { describe, expect, it } from "@effect/vitest";
import { Option } from "effect";
import { label } from "./tool-activity-label.service";

describe("label", () => {
  describe("given a web search", () => {
    it.each(["running", "done"] as const)("should say what was searched while %s", (status) => {
      // Given
      const input = { root: "/d", tool: "WebSearch", input: { query: "tartine" }, status };

      // When
      const text = label(input);

      // Then
      expect(text).toEqual(Option.some("Searched the web for tartine"));
    });
  });

  describe("given a page fetched", () => {
    it("should name only its host", () => {
      // Given
      const input = {
        root: "/d",
        tool: "WebFetch",
        input: { url: "https://x.com/a", prompt: "Summarise" },
        status: "running",
      } as const;

      // When
      const text = label(input);

      // Then
      expect(text).toEqual(Option.some("Reading x.com"));
    });
  });

  describe("given a read of the Dojo's files", () => {
    it.each([
      ["Read", { file_path: "/d/MISSION.md" }, "Reading your mission"],
      ["Read", { file_path: "/d/RESOURCES.md" }, "Reading your resources"],
      ["Read", { file_path: "/d/learning-records/0002-x.md" }, "Reading your learning records"],
      ["Glob", { pattern: "*.md", path: "/d/learning-records" }, "Reading your learning records"],
      ["Grep", { pattern: "crumb", path: "/d/reference" }, "Reading your references"],
      ["Read", { file_path: "/d/reference/tartine.md" }, "Reading your references"],
      ["Read", { file_path: "/d/lessons/0003-ownership.md" }, "Reading lesson 3"],
      ["Read", { file_path: "/d/lessons/0012-traits.md" }, "Reading lesson 12"],
      ["Read", { file_path: "/d/.dojo/dojo.json" }, "Reading your progress"],
      ["Read", { file_path: "/d/scratch.md" }, "Looking through your Dojo"],
      ["Glob", { pattern: "**/*.md" }, "Looking through your Dojo"],
      ["Grep", { pattern: "levain" }, "Looking through your Dojo"],
      ["Read", { file_path: "MISSION.md" }, "Reading your mission"],
    ])("should label %s of %j as %s", (tool, input, expected) => {
      // Given
      const activity = { root: "/d", tool, input, status: "running" } as const;

      // When
      const text = label(activity);

      // Then
      expect(text).toEqual(Option.some(expected));
    });
  });

  describe("given a write of the Dojo's files", () => {
    it.each([
      ["Write", "/d/MISSION.md", "Saving your mission", "Mission saved"],
      ["Edit", "/d/RESOURCES.md", "Saving your resources", "Resources saved"],
      [
        "Write",
        "/d/learning-records/0001-crumb.md",
        "Writing a learning record",
        "Learning record saved",
      ],
      ["Write", "/d/reference/tartine.md", "Writing a reference", "Reference saved"],
      ["Write", "/d/lessons/0003-ownership.md", "Writing lesson 3", "Lesson 3 written"],
      ["Edit", "/d/scratch.md", "Saving a file", "File saved"],
    ])("should label %s of %s as %s, then %s", (tool, path, running, done) => {
      // Given
      const activity = (status: "running" | "done" | "failed") =>
        ({ root: "/d", tool, input: { file_path: path, content: "x" }, status }) as const;

      // When
      const texts = [
        label(activity("running")),
        label(activity("done")),
        label(activity("failed")),
      ];

      // Then
      expect(texts).toEqual([Option.some(running), Option.some(done), Option.some(running)]);
    });
  });

  describe("given the tutor publishing a lesson", () => {
    it("should say so while it runs, and when it fails", () => {
      // Given
      const activity = (status: "running" | "failed") =>
        ({
          root: "/d",
          tool: "mcp__dojo__publish_lesson",
          input: { path: "lessons/0001-ownership.md" },
          status,
        }) as const;

      // When
      const texts = [label(activity("running")), label(activity("failed"))];

      // Then
      expect(texts).toEqual([
        Option.some("Publishing the lesson"),
        Option.some("Publishing the lesson"),
      ]);
    });

    it("should name the lesson it published, from the tool's answer", () => {
      // Given
      const activity = {
        root: "/d",
        tool: "mcp__dojo__publish_lesson",
        input: { path: "lessons/0001-ownership.md" },
        status: "done",
        result: [
          "Published lesson 1, Ownership and borrowing.",
          "It has 1 warning, worth fixing before the learner starts:",
          "line 11: Quiz options have clearly different lengths. Make them similar.",
        ].join("\n"),
      } as const;

      // When
      const text = label(activity);

      // Then
      expect(text).toEqual(Option.some("Published lesson 1, Ownership and borrowing"));
    });
  });

  describe("given the tutor giving feedback", () => {
    it("should say so while it runs, when it fails and when it is done", () => {
      // Given
      const activity = (status: "running" | "failed" | "done") =>
        ({
          root: "/d",
          tool: "mcp__dojo__give_feedback",
          input: { items: [{ blockId: "w1", verdict: "correct", comment: "Bien." }] },
          status,
          ...(status === "done" ? { result: "Feedback saved." } : {}),
        }) as const;

      // When
      const texts = [
        label(activity("running")),
        label(activity("failed")),
        label(activity("done")),
      ];

      // Then
      expect(texts).toEqual([
        Option.some("Reviewing your answers"),
        Option.some("Reviewing your answers"),
        Option.some("Feedback saved"),
      ]);
    });
  });

  describe("given the tutor proposing a lesson", () => {
    it("should say so while it runs, and name the lesson once it is done", () => {
      // Given
      const activity = (status: "running" | "failed" | "done") =>
        ({
          root: "/d",
          tool: "mcp__dojo__propose_lesson",
          input: { title: "Ownership", objective: "Predict moves", duration: 15 },
          status,
        }) as const;

      // When
      const texts = [
        label(activity("running")),
        label(activity("failed")),
        label(activity("done")),
      ];

      // Then
      expect(texts).toEqual([
        Option.some("Proposing a lesson"),
        Option.some("Proposing a lesson"),
        Option.some("Proposed Ownership"),
      ]);
    });
  });

  describe("given activity the learner never sees", () => {
    it.each([
      ["Read", { file_path: "/d/NOTES.md" }, "running"],
      ["Write", { file_path: "/d/NOTES.md", content: "x" }, "running"],
      ["Edit", { file_path: "/d/NOTES.md" }, "done"],
      ["Write", { file_path: "/d/.dojo/dojo.json", content: "{}" }, "running"],
      ["Write", { file_path: "/d/.dojo/dojo.json", content: "{}" }, "failed"],
      ["Read", { file_path: "/etc/hosts" }, "running"],
      ["Write", { file_path: "/d/../other/MISSION.md" }, "done"],
      ["TodoWrite", { todos: [] }, "done"],
    ] as const)("should give no label for %s of %j", (tool, input, status) => {
      // Given
      const activity = { root: "/d", tool, input, status };

      // When
      const text = label(activity);

      // Then
      expect(text).toEqual(Option.none());
    });
  });

  describe("given any labelled activity", () => {
    it.each([
      ["Read", { file_path: "/d/lessons/0003-ownership.md" }],
      ["Write", { file_path: "/d/reference/tartine-bread.md" }],
      ["Read", { file_path: "/d/scratch-notes.md" }],
      ["WebFetch", { url: "https://x.com/secret-page.html" }],
    ])("should never show a file name or path for %s of %j", (tool, input) => {
      // Given
      const activity = { root: "/d", tool, input, status: "done" } as const;

      // When
      const text = label(activity);

      // Then
      expect(
        Option.map(text, (shown) => /\/|\.md|\.html|ownership|tartine|scratch|secret/.test(shown)),
      ).toEqual(Option.some(false));
    });
  });
});
