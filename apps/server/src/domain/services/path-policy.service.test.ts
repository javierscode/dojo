import { describe, expect, it } from "@effect/vitest";
import { decide } from "./path-policy.service";

describe("decide", () => {
  describe("given a read inside the Dojo", () => {
    it.each(["Read", "Glob", "Grep"])("should allow %s", (tool) => {
      // Given
      const input = { root: "/d", tool, path: "/d/reference/bread.md", exists: true };

      // When
      const decision = decide(input);

      // Then
      expect(decision).toEqual("allow");
    });
  });

  describe("given a read of the app's own files", () => {
    it("should allow it", () => {
      // Given
      const input = { root: "/d", tool: "Read", path: "/d/.dojo/dojo.json", exists: true };

      // When
      const decision = decide(input);

      // Then
      expect(decision).toEqual("allow");
    });
  });

  describe("given a read that climbs out of the Dojo", () => {
    it.each([
      ["Read", "/d/../other/MISSION.md"],
      ["Read", "/etc/hosts"],
      ["Glob", "/d/.."],
      ["Grep", "/"],
      ["Read", "/dojo-next-door/MISSION.md"],
    ])("should deny %s of %s", (tool, path) => {
      // Given
      const input = { root: "/d", tool, path, exists: false };

      // When
      const decision = decide(input);

      // Then
      expect(decision).toEqual("deny");
    });
  });

  describe("given a write inside the Dojo", () => {
    it.each([
      ["Write", "/d/lessons/0001-x.md"],
      ["Edit", "/d/MISSION.md"],
      ["Write", "/d/..notes.md"],
    ])("should allow %s of %s", (tool, path) => {
      // Given
      const input = { root: "/d", tool, path, exists: false };

      // When
      const decision = decide(input);

      // Then
      expect(decision).toEqual("allow");
    });
  });

  describe("given a write under .dojo/", () => {
    it.each([
      ["Write", "/d/.dojo/dojo.json"],
      ["Edit", "/d/.dojo/lessons/0001-x.json"],
      ["Write", "/d/lessons/../.dojo/dojo.json"],
      ["Write", "/d/.DOJO/dojo.json"],
      ["Write", "/d/.dojo"],
    ])("should deny %s of %s", (tool, path) => {
      // Given
      const input = { root: "/d", tool, path, exists: false };

      // When
      const decision = decide(input);

      // Then
      expect(decision).toEqual("deny");
    });
  });

  describe("given a write outside the Dojo", () => {
    it.each([
      ["Write", "/other/MISSION.md"],
      ["Edit", "/d/../d2/MISSION.md"],
    ])("should deny %s of %s", (tool, path) => {
      // Given
      const input = { root: "/d", tool, path, exists: false };

      // When
      const decision = decide(input);

      // Then
      expect(decision).toEqual("deny");
    });
  });

  describe("given a tool with no path", () => {
    it.each(["Glob", "Grep", "WebSearch", "WebFetch"])("should allow %s", (tool) => {
      // Given
      const input = { root: "/d", tool, path: undefined, exists: false };

      // When
      const decision = decide(input);

      // Then
      expect(decision).toEqual("allow");
    });
  });

  describe("given a relative path", () => {
    it.each([
      ["Read", "MISSION.md", "allow"],
      ["Read", "../other/MISSION.md", "deny"],
      ["Write", ".dojo/dojo.json", "deny"],
    ])("should resolve %s of %s against the Dojo and %s it", (tool, path, expected) => {
      // Given
      const input = { root: "/d", tool, path, exists: false };

      // When
      const decision = decide(input);

      // Then
      expect(decision).toEqual(expected);
    });
  });

  describe("given a tool the policy does not know, with a path", () => {
    it.each([
      ["NotebookEdit", "/d/.dojo/dojo.json", "deny"],
      ["NotebookEdit", "/elsewhere/x.ipynb", "deny"],
      ["NotebookEdit", "/d/x.ipynb", "allow"],
    ])("should hold %s of %s to the write rule and %s it", (tool, path, expected) => {
      // Given
      const input = { root: "/d", tool, path, exists: false };

      // When
      const decision = decide(input);

      // Then
      expect(decision).toEqual(expected);
    });
  });

  describe("given a write to a learning record already written", () => {
    it.each([
      ["Write", "/d/learning-records/0005-x.md"],
      ["Edit", "/d/learning-records/0005-x.md"],
      ["Edit", "/d/Learning-Records/0005-x.md"],
    ])("should deny %s of %s as a written record", (tool, path) => {
      // Given
      const input = { root: "/d", tool, path, exists: true };

      // When
      const decision = decide(input);

      // Then
      expect(decision).toEqual("deny-written-record");
    });
  });

  describe("given a write of a new learning record", () => {
    it("should allow it", () => {
      // Given
      const input = {
        root: "/d",
        tool: "Write",
        path: "/d/learning-records/0008-y.md",
        exists: false,
      };

      // When
      const decision = decide(input);

      // Then
      expect(decision).toEqual("allow");
    });
  });

  describe("given a read of a learning record", () => {
    it("should allow it", () => {
      // Given
      const input = {
        root: "/d",
        tool: "Read",
        path: "/d/learning-records/0005-x.md",
        exists: true,
      };

      // When
      const decision = decide(input);

      // Then
      expect(decision).toEqual("allow");
    });
  });

  describe("given a write to another file that exists", () => {
    it.each(["/d/MISSION.md", "/d/reference/ownership.md"])(
      "should allow a write to %s",
      (path) => {
        // Given
        const input = { root: "/d", tool: "Edit", path, exists: true };

        // When
        const decision = decide(input);

        // Then
        expect(decision).toEqual("allow");
      },
    );
  });
});
