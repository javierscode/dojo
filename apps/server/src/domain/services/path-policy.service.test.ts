import { describe, expect, it } from "@effect/vitest";
import { decide } from "./path-policy.service";

describe("decide", () => {
  describe("given a read inside the Dojo", () => {
    it.each(["Read", "Glob", "Grep"])("should allow %s", (tool) => {
      // Given
      const input = {
        root: "/d",
        tool,
        path: "/d/reference/bread.md",
        writtenValid: true,
        siblings: [],
      };

      // When
      const decision = decide(input);

      // Then
      expect(decision).toEqual("allow");
    });
  });

  describe("given a read of the app's own files", () => {
    it("should allow it", () => {
      // Given
      const input = {
        root: "/d",
        tool: "Read",
        path: "/d/.dojo/dojo.json",
        writtenValid: true,
        siblings: [],
      };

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
      const input = { root: "/d", tool, path, writtenValid: false, siblings: [] };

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
      const input = { root: "/d", tool, path, writtenValid: false, siblings: [] };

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
      const input = { root: "/d", tool, path, writtenValid: false, siblings: [] };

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
      const input = { root: "/d", tool, path, writtenValid: false, siblings: [] };

      // When
      const decision = decide(input);

      // Then
      expect(decision).toEqual("deny");
    });
  });

  describe("given a tool with no path", () => {
    it.each(["Glob", "Grep", "WebSearch", "WebFetch"])("should allow %s", (tool) => {
      // Given
      const input = { root: "/d", tool, path: undefined, writtenValid: false, siblings: [] };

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
      const input = { root: "/d", tool, path, writtenValid: false, siblings: [] };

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
      const input = { root: "/d", tool, path, writtenValid: false, siblings: [] };

      // When
      const decision = decide(input);

      // Then
      expect(decision).toEqual(expected);
    });
  });

  describe("given a write to a learning record already written that meets its contract", () => {
    it.each([
      ["Write", "/d/learning-records/0005-x.md"],
      ["Edit", "/d/learning-records/0005-x.md"],
      ["Edit", "/d/Learning-Records/0005-x.md"],
    ])("should deny %s of %s as a written record", (tool, path) => {
      // Given
      const input = { root: "/d", tool, path, writtenValid: true, siblings: ["0005-x.md"] };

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
        writtenValid: false,
        siblings: ["0005-x.md", "0007-z.md"],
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
        writtenValid: true,
        siblings: [],
      };

      // When
      const decision = decide(input);

      // Then
      expect(decision).toEqual("allow");
    });
  });

  describe("given a write to another file that exists", () => {
    it.each([
      ["/d/MISSION.md", "MISSION.md"],
      ["/d/reference/ownership.md", "ownership.md"],
      ["/d/reference/Old Notes.md", "Old Notes.md"],
    ])("should allow a write to %s", (path, name) => {
      // Given
      const input = { root: "/d", tool: "Edit", path, writtenValid: true, siblings: [name] };

      // When
      const decision = decide(input);

      // Then
      expect(decision).toEqual("allow");
    });
  });

  describe("given a write to a learning record already written that breaks its contract", () => {
    it.each(["Write", "Edit"])("should allow the %s, so the tutor can fix it", (tool) => {
      // Given
      const input = {
        root: "/d",
        tool,
        path: "/d/learning-records/0005-x.md",
        writtenValid: false,
        siblings: ["0004-w.md", "0005-x.md"],
      };

      // When
      const decision = decide(input);

      // Then
      expect(decision).toEqual("allow");
    });
  });

  describe("given a new learning record whose name is not NNNN-<slug>.md", () => {
    it.each([
      "/d/learning-records/notes.md",
      "/d/learning-records/5-x.md",
      "/d/learning-records/0000-x.md",
      "/d/learning-records/0005-Mi Registro.md",
      "/d/learning-records/0005-x.MD",
    ])("should deny a Write of %s for its name", (path) => {
      // Given
      const input = { root: "/d", tool: "Write", path, writtenValid: false, siblings: [] };

      // When
      const decision = decide(input);

      // Then
      expect(decision).toEqual("deny-record-name");
    });
  });

  describe("given a new learning record whose number another file uses", () => {
    it.each([["0005-x.md"], ["0005-Otro.md"]])(
      "should deny a Write of 0005-y.md beside %s for its number",
      (sibling) => {
        // Given
        const input = {
          root: "/d",
          tool: "Write",
          path: "/d/learning-records/0005-y.md",
          writtenValid: false,
          siblings: [sibling],
        };

        // When
        const decision = decide(input);

        // Then
        expect(decision).toEqual("deny-record-number");
      },
    );
  });

  describe("given a new reference whose name is no slug", () => {
    it.each([
      "/d/reference/Glossary.md",
      "/d/reference/cheat sheet.md",
      "/d/reference/ownership_rules.md",
      "/d/reference/glossary.MD",
    ])("should deny a Write of %s for its name", (path) => {
      // Given
      const input = { root: "/d", tool: "Write", path, writtenValid: false, siblings: [] };

      // When
      const decision = decide(input);

      // Then
      expect(decision).toEqual("deny-reference-name");
    });
  });

  describe("given a new reference named by a slug", () => {
    it("should allow it", () => {
      // Given
      const input = {
        root: "/d",
        tool: "Write",
        path: "/d/reference/borrow-checker.md",
        writtenValid: false,
        siblings: ["glossary.md"],
      };

      // When
      const decision = decide(input);

      // Then
      expect(decision).toEqual("allow");
    });
  });
});
