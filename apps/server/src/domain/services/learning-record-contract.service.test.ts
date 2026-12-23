import { describe, expect, it } from "@effect/vitest";
import { Option } from "effect";
import { learningRecordContract } from "./learning-record-contract.service";

const RECORD = [
  "---",
  "kind: corrected       # understood | prior | corrected | mission",
  "lesson: 2             # the lesson it came from; omitted for the mission interview",
  "supersedes: 5         # optional: the number of an earlier record this one replaces",
  "---",
  "# Asignar un String no lo copia",
  "What the learner showed, in a short paragraph.",
  "",
].join("\n");

const FILE_NAME = "0007-asignar-un-string.md";
const EXISTING = [1, 2, 3, 4, 5, 6];

describe("learningRecordContract", () => {
  describe("given the record in the spec", () => {
    it("should give its parts", () => {
      // Given
      const input = { text: RECORD, fileName: FILE_NAME, existing: EXISTING };

      // When
      const result = learningRecordContract(input);

      // Then
      expect(result).toEqual({
        _tag: "Valid",
        value: {
          number: 7,
          kind: "corrected",
          lesson: Option.some(2),
          supersedes: Option.some(5),
          title: "Asignar un String no lo copia",
          body: "What the learner showed, in a short paragraph.",
        },
      });
    });
  });

  describe("given a record from the mission interview", () => {
    it("should give it with no lesson and nothing superseded", () => {
      // Given
      const text = [
        "---",
        "kind: prior",
        "---",
        "# Ya programa en C",
        "Lleva años con C.",
        "",
      ].join("\n");

      // When
      const result = learningRecordContract({ text, fileName: "0001-c.md", existing: [] });

      // Then
      expect(result).toEqual({
        _tag: "Valid",
        value: {
          number: 1,
          kind: "prior",
          lesson: Option.none(),
          supersedes: Option.none(),
          title: "Ya programa en C",
          body: "Lleva años con C.",
        },
      });
    });
  });

  describe("given a kind the contract doesn't name", () => {
    it("should give an issue on the kind's line", () => {
      // Given
      const text = RECORD.replace("kind: corrected", "kind: guessed");

      // When
      const result = learningRecordContract({ text, fileName: FILE_NAME, existing: EXISTING });

      // Then
      expect(result).toEqual({
        _tag: "Issues",
        issues: [
          {
            line: 2,
            message: "A learning record's kind is understood, prior, corrected or mission.",
          },
        ],
      });
    });
  });

  describe("given a corrected record with no lesson", () => {
    it("should give an issue on the kind's line", () => {
      // Given
      const text = RECORD.replace(/^lesson:.*\n/m, "");

      // When
      const result = learningRecordContract({ text, fileName: FILE_NAME, existing: EXISTING });

      // Then
      expect(result).toEqual({
        _tag: "Issues",
        issues: [
          {
            line: 2,
            message: 'A corrected learning record names the lesson it came from: "lesson: <n>".',
          },
        ],
      });
    });
  });

  describe("given a record that supersedes one that doesn't exist", () => {
    it("should give an issue on the supersedes line", () => {
      // Given
      const text = RECORD.replace("supersedes: 5", "supersedes: 9");

      // When
      const result = learningRecordContract({ text, fileName: FILE_NAME, existing: EXISTING });

      // Then
      expect(result).toEqual({
        _tag: "Issues",
        issues: [{ line: 4, message: "supersedes: 9 names no earlier learning record." }],
      });
    });
  });

  describe("given a file name without its number", () => {
    it("should give an issue on line 1", () => {
      // Given
      const input = { text: RECORD, fileName: "asignar-un-string.md", existing: EXISTING };

      // When
      const result = learningRecordContract(input);

      // Then
      expect(result).toEqual({
        _tag: "Issues",
        issues: [
          {
            line: 1,
            message:
              "A learning record's file is named NNNN-<slug>.md, as in 0007-asignar-un-string.md.",
          },
        ],
      });
    });
  });

  describe("given a record without frontmatter", () => {
    it("should give an issue on line 1", () => {
      // Given
      const text = "# Asignar un String no lo copia\nWhat the learner showed.\n";

      // When
      const result = learningRecordContract({ text, fileName: FILE_NAME, existing: EXISTING });

      // Then
      expect(result).toEqual({
        _tag: "Issues",
        issues: [
          {
            line: 1,
            message:
              'A learning record starts with its frontmatter between "---" lines: kind, lesson and supersedes.',
          },
        ],
      });
    });
  });

  describe("given a record without a title", () => {
    it("should give an issue on the line after the frontmatter", () => {
      // Given
      const text = RECORD.replace("# Asignar un String no lo copia\n", "");

      // When
      const result = learningRecordContract({ text, fileName: FILE_NAME, existing: EXISTING });

      // Then
      expect(result).toEqual({
        _tag: "Issues",
        issues: [
          {
            line: 6,
            message: 'A learning record has a "# " heading after its frontmatter: its title.',
          },
        ],
      });
    });
  });

  describe("given a record whose title holds a generic type", () => {
    it("should keep the type in the title", () => {
      // Given
      const text = RECORD.replace(
        "# Asignar un String no lo copia",
        "# Knows when to return Option<T>",
      );

      // When
      const result = learningRecordContract({ text, fileName: FILE_NAME, existing: EXISTING });

      // Then
      expect(result._tag === "Valid" ? result.value.title : result).toEqual(
        "Knows when to return Option<T>",
      );
    });
  });

  describe("given a record whose # heading is empty", () => {
    it("should give an issue on the heading", () => {
      // Given
      const text = RECORD.replace("# Asignar un String no lo copia", "# ");

      // When
      const result = learningRecordContract({ text, fileName: FILE_NAME, existing: EXISTING });

      // Then
      expect(result).toEqual({
        _tag: "Issues",
        issues: [{ line: 6, message: 'A learning record\'s "# " heading holds its title.' }],
      });
    });
  });
});
