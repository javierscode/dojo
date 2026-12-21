import { describe, expect, it } from "@effect/vitest";
import { referenceContract } from "./reference-contract.service";

describe("referenceContract", () => {
  describe("given a reference with its title", () => {
    it("should give its title and body", () => {
      // Given
      const text = "# Ownership cheat sheet\n\nAny **Markdown**.\n\n- a list\n";

      // When
      const result = referenceContract(text);

      // Then
      expect(result).toEqual({
        _tag: "Valid",
        value: { title: "Ownership cheat sheet", body: "Any **Markdown**.\n\n- a list" },
      });
    });
  });

  describe("given text that doesn't start with a # heading", () => {
    it("should give an issue on line 1", () => {
      // Given
      const text = "Some notes.\n\n# Ownership cheat sheet\n";

      // When
      const result = referenceContract(text);

      // Then
      expect(result).toEqual({
        _tag: "Issues",
        issues: [{ line: 1, message: 'A reference starts with a "# " heading: its title.' }],
      });
    });
  });
});
