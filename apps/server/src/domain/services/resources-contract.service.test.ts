import { describe, expect, it } from "@effect/vitest";
import { resourcesContract } from "./resources-contract.service";

const BOOK =
  "- [The Rust Book, ch. 4–10](https://doc.rust-lang.org/book/) (primary): why it is here and how to use it.";
const MATRIX = "- [Rust Embedded on Matrix](https://matrix.to/#/#rust-embedded:matrix.org): …";

describe("resourcesContract", () => {
  describe("given the resources in the spec", () => {
    it("should give their groups", () => {
      // Given
      const text = lines(
        "# Resources",
        "## To learn from",
        BOOK,
        "## People to ask",
        MATRIX,
        "## Still missing",
        "A paragraph on what the tutor couldn't find yet.",
      );

      // When
      const result = resourcesContract(text);

      // Then
      expect(result).toEqual({
        _tag: "Valid",
        value: {
          toLearnFrom: [
            {
              title: "The Rust Book, ch. 4–10",
              url: "https://doc.rust-lang.org/book/",
              primary: true,
              note: "why it is here and how to use it.",
            },
          ],
          peopleToAsk: [
            {
              title: "Rust Embedded on Matrix",
              url: "https://matrix.to/#/#rust-embedded:matrix.org",
              primary: false,
              note: "…",
            },
          ],
          peopleToAskNote: "",
          stillMissing: "A paragraph on what the tutor couldn't find yet.",
        },
      });
    });
  });

  describe("given People to ask saying the learner wants no communities", () => {
    it("should give no one to ask, and what it says as its note", () => {
      // Given
      const text = lines(
        "# Resources",
        "## To learn from",
        BOOK,
        "## People to ask",
        "The learner prefers to work **alone**.",
        "## Still missing",
        "Nada.",
      );

      // When
      const result = resourcesContract(text);

      // Then
      expect(
        result._tag === "Valid"
          ? { peopleToAsk: result.value.peopleToAsk, note: result.value.peopleToAskNote }
          : result,
      ).toEqual({ peopleToAsk: [], note: "The learner prefers to work **alone**." });
    });
  });

  describe("given People to ask with prose around its list", () => {
    it("should give the people, and the prose as its note", () => {
      // Given
      const text = lines(
        "# Resources",
        "## To learn from",
        BOOK,
        "## People to ask",
        "Start with the chat.",
        "",
        MATRIX,
        "",
        "Ask in English.",
        "## Still missing",
        "Nada.",
      );

      // When
      const result = resourcesContract(text);

      // Then
      expect(
        result._tag === "Valid"
          ? {
              people: result.value.peopleToAsk.map((entry) => entry.title),
              note: result.value.peopleToAskNote,
            }
          : result,
      ).toEqual({
        people: ["Rust Embedded on Matrix"],
        note: "Start with the chat.\n\nAsk in English.",
      });
    });
  });

  describe("given a resource whose link is no web page", () => {
    it("should give an issue on its line", () => {
      // Given
      const text = lines(
        "# Resources",
        "## To learn from",
        BOOK,
        "## People to ask",
        "- [Mis notas](file:///Users/me/notes.md): lo que apunté.",
        "## Still missing",
        "Nada.",
      );

      // When
      const result = resourcesContract(text);

      // Then
      expect(result).toEqual({
        _tag: "Issues",
        issues: [{ line: 5, message: "Each resource links to a web page (http or https)." }],
      });
    });
  });

  describe("given two resources marked primary", () => {
    it("should give an issue on the second one's line", () => {
      // Given
      const text = lines(
        "# Resources",
        "## To learn from",
        BOOK,
        "- [Rustlings](https://github.com/rust-lang/rustlings) (primary): ejercicios.",
        "## People to ask",
        MATRIX,
        "## Still missing",
        "Nada.",
      );

      // When
      const result = resourcesContract(text);

      // Then
      expect(result).toEqual({
        _tag: "Issues",
        issues: [{ line: 4, message: "Exactly one resource is marked (primary)." }],
      });
    });
  });

  describe("given no resource marked primary", () => {
    it("should give an issue on the To learn from heading's line", () => {
      // Given
      const text = lines(
        "# Resources",
        "## To learn from",
        "- [Rustlings](https://github.com/rust-lang/rustlings): ejercicios.",
        "## People to ask",
        MATRIX,
        "## Still missing",
        "Nada.",
      );

      // When
      const result = resourcesContract(text);

      // Then
      expect(result).toEqual({
        _tag: "Issues",
        issues: [{ line: 2, message: "Exactly one resource is marked (primary)." }],
      });
    });
  });

  describe("given a resource that doesn't start with a link", () => {
    it("should give an issue on its line", () => {
      // Given
      const text = lines(
        "# Resources",
        "## To learn from",
        BOOK,
        "## People to ask",
        "- Mi compañero Juan.",
        "## Still missing",
        "Nada.",
      );

      // When
      const result = resourcesContract(text);

      // Then
      expect(result).toEqual({
        _tag: "Issues",
        issues: [
          {
            line: 5,
            message: 'Each resource starts with its link: "- [Title](https://…): why it is here."',
          },
        ],
      });
    });
  });

  describe("given resources without their Still missing section", () => {
    it("should give an issue on the line after the end", () => {
      // Given
      const text = lines("# Resources", "## To learn from", BOOK, "## People to ask", MATRIX);

      // When
      const result = resourcesContract(text);

      // Then
      expect(result).toEqual({
        _tag: "Issues",
        issues: [
          {
            line: 6,
            message: 'RESOURCES.md needs a "## Still missing" section after "## People to ask".',
          },
        ],
      });
    });
  });

  describe("given a resource whose title holds a generic type", () => {
    it("should keep the type in the title", () => {
      // Given
      const text = lines(
        "# Resources",
        "## To learn from",
        "- [Vec<T> in std](https://doc.rust-lang.org/std/vec/struct.Vec.html) (primary): the API.",
        "## People to ask",
        MATRIX,
        "## Still missing",
        "Nada.",
      );

      // When
      const result = resourcesContract(text);

      // Then
      expect(
        result._tag === "Valid" ? result.value.toLearnFrom.map(({ title }) => title) : result,
      ).toEqual(["Vec<T> in std"]);
    });
  });

  describe("given a resource whose link has no title", () => {
    it("should give an issue on its line", () => {
      // Given
      const text = lines(
        "# Resources",
        "## To learn from",
        BOOK,
        "## People to ask",
        "- [](https://matrix.to/#/#rust-embedded:matrix.org): …",
        "## Still missing",
        "Nada.",
      );

      // When
      const result = resourcesContract(text);

      // Then
      expect(result).toEqual({
        _tag: "Issues",
        issues: [
          { line: 5, message: 'Each resource\'s link holds its title: "- [Title](https://…)".' },
        ],
      });
    });
  });
});

function lines(...all: ReadonlyArray<string>): string {
  return `${all.join("\n")}\n`;
}
