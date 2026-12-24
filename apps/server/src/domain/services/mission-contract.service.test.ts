import { describe, expect, it } from "@effect/vitest";
import { missionContract } from "./mission-contract.service";

const NAME = "# Rust para firmware en ESP32";
const WHY = "Quiero llevar mi firmware de C a Rust en un ESP32-C3.";
const SUCCESS = [
  "## Success looks like",
  "- Un blinky en Rust corriendo en mi placa.",
  "- Leer un sensor por I2C sin `unsafe`.",
];
const CONSTRAINTS = ["## Constraints", "- Unas 5 horas por semana."];
const OUT_OF_SCOPE = ["## Out of scope", "- Bluetooth."];

describe("missionContract", () => {
  describe("given a mission with its three sections in order", () => {
    it("should give its parts", () => {
      // Given
      const text = lines(NAME, WHY, ...SUCCESS, ...CONSTRAINTS, ...OUT_OF_SCOPE);

      // When
      const result = missionContract(text);

      // Then
      expect(result).toEqual({
        _tag: "Valid",
        value: {
          name: "Rust para firmware en ESP32",
          why: "Quiero llevar mi firmware de C a Rust en un ESP32-C3.",
          successLooksLike: [
            "Un blinky en Rust corriendo en mi placa.",
            "Leer un sensor por I2C sin `unsafe`.",
          ],
          constraints: ["Unas 5 horas por semana."],
          outOfScope: ["Bluetooth."],
        },
      });
    });

    it("should keep a why of several paragraphs as Markdown", () => {
      // Given
      const text = lines(
        NAME,
        "",
        "Trabajo con **C** desde hace años.",
        "",
        "Quiero algo más seguro.",
        "",
        ...SUCCESS,
        ...CONSTRAINTS,
        ...OUT_OF_SCOPE,
      );

      // When
      const result = missionContract(text);

      // Then
      expect(result._tag === "Valid" ? result.value.why : result).toEqual(
        "Trabajo con **C** desde hace años.\n\nQuiero algo más seguro.",
      );
    });
  });

  describe("given a mission without its Constraints heading", () => {
    it("should give an issue on the line the section should start", () => {
      // Given
      const text = lines(NAME, WHY, ...SUCCESS, CONSTRAINTS[1]!, ...OUT_OF_SCOPE);

      // When
      const result = missionContract(text);

      // Then
      expect(result).toEqual({
        _tag: "Issues",
        issues: [
          {
            line: 7,
            message: 'MISSION.md needs a "## Constraints" section after "## Success looks like".',
          },
        ],
      });
    });
  });

  describe("given a mission whose last section is missing", () => {
    it("should give an issue on the line after the end", () => {
      // Given
      const text = lines(NAME, WHY, ...SUCCESS, ...CONSTRAINTS);

      // When
      const result = missionContract(text);

      // Then
      expect(result).toEqual({
        _tag: "Issues",
        issues: [
          {
            line: 8,
            message: 'MISSION.md needs a "## Out of scope" section after "## Constraints".',
          },
        ],
      });
    });
  });

  describe("given a mission with Out of scope before Constraints", () => {
    it("should give an issue on the misplaced heading's line", () => {
      // Given
      const text = lines(NAME, WHY, ...SUCCESS, ...OUT_OF_SCOPE, ...CONSTRAINTS);

      // When
      const result = missionContract(text);

      // Then
      expect(result).toEqual({
        _tag: "Issues",
        issues: [
          {
            line: 6,
            message: 'MISSION.md needs "## Out of scope" after "## Constraints".',
          },
        ],
      });
    });
  });

  describe("given a mission without a # heading", () => {
    it("should give an issue on line 1", () => {
      // Given
      const text = lines(WHY, ...SUCCESS, ...CONSTRAINTS, ...OUT_OF_SCOPE);

      // When
      const result = missionContract(text);

      // Then
      expect(result).toEqual({
        _tag: "Issues",
        issues: [{ line: 1, message: 'MISSION.md starts with a "# " heading: the Dojo\'s name.' }],
      });
    });
  });

  describe("given a mission with a section that holds no list", () => {
    it("should give an issue on the section's heading", () => {
      // Given
      const text = lines(NAME, WHY, ...SUCCESS, "## Constraints", "Ninguna.", ...OUT_OF_SCOPE);

      // When
      const result = missionContract(text);

      // Then
      expect(result).toEqual({
        _tag: "Issues",
        issues: [
          {
            line: 6,
            message: 'MISSION.md lists its "## Constraints" as "- " items, and nothing else.',
          },
        ],
      });
    });
  });

  describe("given a mission with a section the contract doesn't name", () => {
    it("should give an issue on its heading", () => {
      // Given
      const text = lines(NAME, WHY, ...SUCCESS, ...CONSTRAINTS, ...OUT_OF_SCOPE, "## Notas", "- x");

      // When
      const result = missionContract(text);

      // Then
      expect(result).toEqual({
        _tag: "Issues",
        issues: [
          {
            line: 10,
            message:
              'MISSION.md has only the sections "## Success looks like", "## Constraints" and "## Out of scope".',
          },
        ],
      });
    });
  });

  describe("given a mission that says nothing under its heading", () => {
    it("should give an issue on the heading", () => {
      // Given
      const text = lines(NAME, ...SUCCESS, ...CONSTRAINTS, ...OUT_OF_SCOPE);

      // When
      const result = missionContract(text);

      // Then
      expect(result).toEqual({
        _tag: "Issues",
        issues: [
          {
            line: 1,
            message: 'MISSION.md says why the learner wants this under its "# " heading.',
          },
        ],
      });
    });
  });

  describe("given a mission whose name holds a generic type", () => {
    it("should keep the type in the name", () => {
      // Given
      const text = lines(
        "# Rust: Vec<T> without fear",
        WHY,
        ...SUCCESS,
        ...CONSTRAINTS,
        ...OUT_OF_SCOPE,
      );

      // When
      const result = missionContract(text);

      // Then
      expect(result._tag === "Valid" ? result.value.name : result).toEqual(
        "Rust: Vec<T> without fear",
      );
    });
  });

  describe("given a mission whose # heading is empty", () => {
    it("should give an issue on the heading", () => {
      // Given
      const text = lines("# ", WHY, ...SUCCESS, ...CONSTRAINTS, ...OUT_OF_SCOPE);

      // When
      const result = missionContract(text);

      // Then
      expect(result).toEqual({
        _tag: "Issues",
        issues: [{ line: 1, message: "MISSION.md's \"# \" heading holds the Dojo's name." }],
      });
    });
  });
});

function lines(...all: ReadonlyArray<string>): string {
  return `${all.join("\n")}\n`;
}
