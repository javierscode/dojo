import { describe, expect, it } from "@effect/vitest";
import { decide } from "./path-policy.service";

describe("decide", () => {
  describe("given a read inside the Dojo", () => {
    it.each(["Read", "Glob", "Grep"])("should allow %s", (tool) => {
      // Given
      const input = { root: "/d", tool, path: "/d/reference/bread.md" };

      // When
      const decision = decide(input);

      // Then
      expect(decision).toEqual("allow");
    });
  });

  describe("given a read of the app's own files", () => {
    it("should allow it", () => {
      // Given
      const input = { root: "/d", tool: "Read", path: "/d/.dojo/dojo.json" };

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
      const input = { root: "/d", tool, path };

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
      const input = { root: "/d", tool, path };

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
      const input = { root: "/d", tool, path };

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
      const input = { root: "/d", tool, path };

      // When
      const decision = decide(input);

      // Then
      expect(decision).toEqual("deny");
    });
  });

  describe("given a tool with no path", () => {
    it.each(["Glob", "Grep", "WebSearch", "WebFetch"])("should allow %s", (tool) => {
      // Given
      const input = { root: "/d", tool, path: undefined };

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
      const input = { root: "/d", tool, path };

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
      const input = { root: "/d", tool, path };

      // When
      const decision = decide(input);

      // Then
      expect(decision).toEqual(expected);
    });
  });
});
