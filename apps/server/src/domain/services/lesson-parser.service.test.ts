import { WebUrl } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Option } from "effect";
import {
  CodeBlock,
  CustomBlock,
  FreeformBlock,
  ProseBlock,
  QuizBlock,
} from "@/domain/entities/block.entity";
import { LessonFrontmatter } from "@/domain/entities/lesson-frontmatter.entity";
import { BlockId } from "@/domain/value-objects/block-id.vo";
import { parse, parseDraft } from "./lesson-parser.service";

// docs/SPEC.md's example, one array item per line, so line N is LINES[N - 1].
const LINES = [
  "---",
  "title: Ownership and borrowing",
  "objective: Predict when a value moves and when it is borrowed.",
  "duration: 15            # minutes, estimated",
  "primarySource:",
  "  title: The Rust Book, ch. 4",
  "  url: https://doc.rust-lang.org/book/ch04-00-understanding-ownership.html",
  "---",
  "",
  "Plain Markdown is a `prose` block.",
  "",
  "```quiz id=w1 warmup",
  "question: What does `let b = a;` do to a `String` named `a`?",
  "attempts: 1",
  "options:",
  "  - text: Moves it, so `a` is invalid",
  "    correct: true",
  "    explanation: String is not Copy, so the value moves.",
  "  - text: Copies it, so both stay valid",
  "  - text: Borrows it until `b` drops",
  "```",
  "",
  "```rust",
  'fn main() { let s = String::from("hi"); }',
  "```",
  "",
  "````freeform id=f1",
  "mode: code",
  "language: rust",
  "prompt: Write a function that takes a `&str` and returns its length.",
  "solution: |",
  "  ```rust",
  "  fn len(s: &str) -> usize { s.len() }",
  "  ```",
  "````",
  "",
  "```custom id=order answer",
  '<div id="app"></div>',
  "<script>/* uses dojo.answer, dojo.setAnswer, dojo.state, dojo.setState, dojo.readOnly, dojo.ask */</script>",
  "```",
];

const LESSON = `${LINES.join("\n")}\n`;

const CONTEXT = { hasEarlierLessons: true, references: [] };

const FRONTMATTER = new LessonFrontmatter({
  title: "Ownership and borrowing",
  objective: "Predict when a value moves and when it is borrowed.",
  duration: 15,
  primarySource: {
    title: "The Rust Book, ch. 4",
    url: WebUrl.make("https://doc.rust-lang.org/book/ch04-00-understanding-ownership.html"),
  },
});

const PROSE = new ProseBlock({ markdown: "Plain Markdown is a `prose` block." });

const QUIZ = new QuizBlock({
  id: BlockId.make("w1"),
  warmup: true,
  question: "What does `let b = a;` do to a `String` named `a`?",
  attempts: 1,
  options: [
    {
      text: "Moves it, so `a` is invalid",
      correct: true,
      explanation: Option.some("String is not Copy, so the value moves."),
    },
    { text: "Copies it, so both stay valid", correct: false, explanation: Option.none() },
    { text: "Borrows it until `b` drops", correct: false, explanation: Option.none() },
  ],
  explanation: Option.none(),
});

const CODE = new CodeBlock({
  language: "rust",
  code: 'fn main() { let s = String::from("hi"); }',
});

const FREEFORM = new FreeformBlock({
  id: BlockId.make("f1"),
  warmup: false,
  mode: "code",
  language: Option.some("rust"),
  prompt: "Write a function that takes a `&str` and returns its length.",
  solution: "```rust\nfn len(s: &str) -> usize { s.len() }\n```\n",
});

const CUSTOM = new CustomBlock({
  id: BlockId.make("order"),
  answer: true,
  html: '<div id="app"></div>\n<script>/* uses dojo.answer, dojo.setAnswer, dojo.state, dojo.setState, dojo.readOnly, dojo.ask */</script>',
});

/** The lesson with `line`'s text (1-based) replaced by `replacement`'s lines; none deletes it. */
function withLine(line: number, ...replacement: ReadonlyArray<string>): string {
  return withLines(line, line, ...replacement);
}

/** The lesson with lines `from` to `to` (1-based, inclusive) replaced by `replacement`. */
function withLines(from: number, to: number, ...replacement: ReadonlyArray<string>): string {
  return `${[...LINES.slice(0, from - 1), ...replacement, ...LINES.slice(to)].join("\n")}\n`;
}

/** The lesson cut after `line`, as the tutor's `Write` has streamed it so far. */
function cutAfter(line: number): string {
  return `${LINES.slice(0, line).join("\n")}\n`;
}

describe("parse", () => {
  describe("given the lesson in the spec", () => {
    it("should give its frontmatter and its five blocks in order", () => {
      // Given
      const text = LESSON;

      // When
      const result = parse(text, CONTEXT);

      // Then
      expect(result).toEqual({
        _tag: "Valid",
        value: {
          frontmatter: FRONTMATTER,
          blocks: [PROSE, QUIZ, CODE, FREEFORM, CUSTOM],
          warnings: [],
        },
      });
    });
  });

  describe("given a mermaid fence between paragraphs", () => {
    it("should keep it inside one prose block", () => {
      // Given
      const text = withLine(
        10,
        "Plain Markdown is a `prose` block.",
        "",
        "```mermaid",
        "graph LR; a --> b",
        "```",
        "",
        "More prose.",
      );

      // When
      const result = parse(text, CONTEXT);

      // Then
      expect(result).toEqual({
        _tag: "Valid",
        value: {
          frontmatter: FRONTMATTER,
          blocks: [
            new ProseBlock({
              markdown:
                "Plain Markdown is a `prose` block.\n\n```mermaid\ngraph LR; a --> b\n```\n\nMore prose.",
            }),
            QUIZ,
            CODE,
            FREEFORM,
            CUSTOM,
          ],
          warnings: [],
        },
      });
    });
  });

  describe("given an indented code block whose first line looks like a fence", () => {
    it("should keep it inside the prose block", () => {
      // Given
      const text = withLine(
        10,
        "Plain Markdown is a `prose` block.",
        "",
        "    ```rust",
        "    let a = 1;",
        "    ```",
      );

      // When
      const result = parse(text, CONTEXT);

      // Then
      expect(result).toEqual({
        _tag: "Valid",
        value: {
          frontmatter: FRONTMATTER,
          blocks: [
            new ProseBlock({
              markdown:
                "Plain Markdown is a `prose` block.\n\n    ```rust\n    let a = 1;\n    ```",
            }),
            QUIZ,
            CODE,
            FREEFORM,
            CUSTOM,
          ],
          warnings: [],
        },
      });
    });
  });

  describe("given a fence without a language", () => {
    it("should give a code block in text", () => {
      // Given
      const text = withLine(23, "```");

      // When
      const result = parse(text, CONTEXT);

      // Then
      expect(result).toEqual({
        _tag: "Valid",
        value: {
          frontmatter: FRONTMATTER,
          blocks: [
            PROSE,
            QUIZ,
            new CodeBlock({ language: "text", code: CODE.code }),
            FREEFORM,
            CUSTOM,
          ],
          warnings: [],
        },
      });
    });
  });

  describe("given a fence holding a fence of the other character", () => {
    it("should give one block with the inner fence in its body", () => {
      // Given
      const text = withLines(
        27,
        35,
        "```freeform id=f1",
        ...LINES.slice(27, 31),
        "  ~~~rust",
        LINES[32] ?? "",
        "  ~~~",
        "```",
      );

      // When
      const result = parse(text, CONTEXT);

      // Then
      expect(result).toEqual({
        _tag: "Valid",
        value: {
          frontmatter: FRONTMATTER,
          blocks: [
            PROSE,
            QUIZ,
            CODE,
            new FreeformBlock({
              ...FREEFORM,
              solution: "~~~rust\nfn len(s: &str) -> usize { s.len() }\n~~~\n",
            }),
            CUSTOM,
          ],
          warnings: [],
        },
      });
    });
  });

  describe("given a link to an existing reference", () => {
    it("should give the lesson with the link in its prose", () => {
      // Given
      const text = withLine(
        10,
        "Plain Markdown is a `prose` block. [see](../reference/ownership.md)",
      );

      // When
      const result = parse(text, { hasEarlierLessons: true, references: ["ownership"] });

      // Then
      expect(result).toEqual({
        _tag: "Valid",
        value: {
          frontmatter: FRONTMATTER,
          blocks: [
            new ProseBlock({
              markdown: "Plain Markdown is a `prose` block. [see](../reference/ownership.md)",
            }),
            QUIZ,
            CODE,
            FREEFORM,
            CUSTOM,
          ],
          warnings: [],
        },
      });
    });
  });

  describe("given quiz options of clearly different lengths", () => {
    it("should give the lesson with a warning on the quiz's fence", () => {
      // Given
      const text = withLines(
        16,
        20,
        "  - text: Moves it",
        "    correct: true",
        "  - text: Copies it, so both stay valid until drop",
      );

      // When
      const result = parse(text, CONTEXT);

      // Then
      expect(result).toEqual({
        _tag: "Valid",
        value: {
          frontmatter: FRONTMATTER,
          blocks: [
            PROSE,
            new QuizBlock({
              ...QUIZ,
              options: [
                { text: "Moves it", correct: true, explanation: Option.none() },
                {
                  text: "Copies it, so both stay valid until drop",
                  correct: false,
                  explanation: Option.none(),
                },
              ],
            }),
            CODE,
            FREEFORM,
            CUSTOM,
          ],
          warnings: [
            {
              line: 12,
              message: "Quiz options have clearly different lengths. Make them similar.",
            },
          ],
        },
      });
    });
  });

  describe("given a lesson that breaks a rule", () => {
    it.each([
      {
        rule: "without frontmatter",
        text: withLines(1, 9),
        hasEarlierLessons: true,
        issues: [
          {
            line: 1,
            message:
              'A lesson starts with its frontmatter between "---" lines: title, objective, duration and primarySource.',
          },
        ],
      },
      {
        rule: "without primarySource",
        text: withLines(5, 7),
        hasEarlierLessons: true,
        issues: [{ line: 1, message: "The frontmatter needs primarySource, with title and url." }],
      },
      {
        rule: "with a primarySource missing its url",
        text: withLine(7),
        hasEarlierLessons: true,
        issues: [{ line: 5, message: "The frontmatter needs primarySource, with title and url." }],
      },
      {
        rule: "with a duration that isn't minutes",
        text: withLine(4, "duration: a quarter of an hour"),
        hasEarlierLessons: true,
        issues: [
          {
            line: 4,
            message: "The frontmatter needs duration, the estimated minutes as a whole number.",
          },
        ],
      },
      {
        rule: "with a key the frontmatter doesn't hold",
        text: withLine(4, "duration: 15", "tags: rust"),
        hasEarlierLessons: true,
        issues: [
          {
            line: 5,
            message: "The frontmatter holds only title, objective, duration and primarySource.",
          },
        ],
      },
      {
        rule: "without any quiz or freeform",
        text: `${[...LINES.slice(0, 11), ...LINES.slice(22, 26), ...LINES.slice(36)].join("\n")}\n`,
        hasEarlierLessons: false,
        issues: [
          {
            line: 20,
            message: "A lesson needs at least one retrieval block: a quiz or a freeform.",
          },
        ],
      },
      {
        rule: "with earlier lessons and no warmup on the first retrieval block",
        text: withLine(12, "```quiz id=w1"),
        hasEarlierLessons: true,
        issues: [
          {
            line: 12,
            message:
              "The Dojo has earlier lessons, so the first retrieval block, w1, needs warmup.",
          },
        ],
      },
      {
        rule: "with a second block id=w1",
        text: withLine(27, "````freeform id=w1"),
        hasEarlierLessons: true,
        issues: [
          {
            line: 27,
            message: "Another block already has id=w1. Each id is unique within the lesson.",
          },
        ],
      },
      {
        rule: "with a quiz without an id",
        text: withLine(12, "```quiz warmup"),
        hasEarlierLessons: true,
        issues: [{ line: 12, message: "A quiz block needs id=<id> in its info string." }],
      },
      {
        rule: "with an id that isn't one word",
        text: withLine(27, "````freeform id=f.1"),
        hasEarlierLessons: true,
        issues: [
          {
            line: 27,
            message:
              "id=f.1 isn't an id. An id holds only letters, digits, dashes and underscores.",
          },
        ],
      },
      {
        rule: "with warmup on the custom block",
        text: withLine(37, "```custom id=order answer warmup"),
        hasEarlierLessons: true,
        issues: [{ line: 37, message: "Only quiz and freeform blocks take warmup." }],
      },
      {
        rule: "with answer on the quiz",
        text: withLine(12, "```quiz id=w1 warmup answer"),
        hasEarlierLessons: true,
        issues: [{ line: 12, message: "Only custom blocks take answer." }],
      },
      {
        rule: "with an id on a code block",
        text: withLine(23, "```rust id=main"),
        hasEarlierLessons: true,
        issues: [{ line: 23, message: "Only quiz, freeform and custom blocks take an id." }],
      },
      {
        rule: "with anything else in the info string",
        text: withLine(12, '```quiz id=w1 warmup title="Moves"'),
        hasEarlierLessons: true,
        issues: [
          {
            line: 12,
            message:
              'title="Moves" doesn\'t go in the info string, which holds only the type, id=<id>, warmup and answer. Put it in the body.',
          },
        ],
      },
      {
        rule: "with two options correct: true",
        text: withLine(19, "  - text: Copies it, so both stay valid", "    correct: true"),
        hasEarlierLessons: true,
        issues: [
          { line: 12, message: "A quiz has exactly one correct option, and this one has 2." },
        ],
      },
      {
        rule: "with a quiz body that isn't valid YAML",
        text: withLine(17, "   correct: true"),
        hasEarlierLessons: true,
        issues: [
          {
            line: 17,
            message: "The quiz's body isn't valid YAML: Sequence item without - indicator.",
          },
        ],
      },
      {
        rule: "with a quiz body that doesn't match the quiz's schema",
        text: withLine(14, "attempts: two"),
        hasEarlierLessons: true,
        issues: [{ line: 14, message: "The quiz's attempts: Expected number." }],
      },
      {
        rule: "with a quiz body missing its question",
        text: withLine(13),
        hasEarlierLessons: true,
        issues: [{ line: 12, message: "The quiz's question: Missing key." }],
      },
      {
        rule: "with a freeform in a mode that doesn't exist",
        text: withLine(28, "mode: essay"),
        hasEarlierLessons: true,
        issues: [
          { line: 28, message: 'The freeform\'s mode: Expected "recall" | "write" | "code".' },
        ],
      },
      {
        rule: "with a quiz inside a list",
        text: withLine(
          10,
          "- Plain Markdown is a `prose` block.",
          "",
          "  ```quiz id=n1",
          "  question: Which one?",
          "  options:",
          "    - text: This one",
          "      correct: true",
          "    - text: That one",
          "  ```",
        ),
        hasEarlierLessons: true,
        issues: [
          { line: 12, message: "A quiz block goes at the top level, not inside a list or quote." },
        ],
      },
      {
        rule: "with a custom block inside a quote",
        text: withLine(10, "> ```custom id=n2", "> <p>Hi</p>", "> ```"),
        hasEarlierLessons: true,
        issues: [
          {
            line: 10,
            message: "A custom block goes at the top level, not inside a list or quote.",
          },
        ],
      },
      {
        rule: "with a fence no longer than the fence inside it",
        text: withLines(27, 35, "```freeform id=f1", ...LINES.slice(27, 34), "```"),
        hasEarlierLessons: true,
        issues: [
          {
            line: 32,
            message:
              "The block on line 27 holds a fence, so the inner fence's closing line ends the block early. Open and close the block with ````.",
          },
          {
            line: 37,
            message:
              "The block on line 35 holds a fence, so the inner fence's closing line ends the block early. Open and close the block with ````.",
          },
        ],
      },
      {
        rule: "with a fence that never closes",
        text: withLine(40),
        hasEarlierLessons: true,
        issues: [
          {
            line: 37,
            message: "This fence never closes. End the block with a line of ```.",
          },
        ],
      },
      {
        rule: "with a link to a reference that doesn't exist",
        text: withLine(10, "Plain Markdown is a `prose` block. [see](../reference/missing.md)"),
        hasEarlierLessons: true,
        issues: [
          {
            line: 10,
            message:
              "../reference/missing.md doesn't exist. Write the reference first, or remove the link.",
          },
        ],
      },
    ])("should give an issue on its line $rule", ({ text, hasEarlierLessons, issues }) => {
      // Given
      const context = { hasEarlierLessons, references: ["ownership"] };

      // When
      const result = parse(text, context);

      // Then
      expect(result).toEqual({ _tag: "Issues", issues, warnings: [] });
    });
  });

  describe("given a lesson that breaks a rule and has quiz options of clearly different lengths", () => {
    it("should give the warning beside the issue", () => {
      // Given
      const text = withLines(
        16,
        20,
        "  - text: Moves it",
        "    correct: true",
        "  - text: Copies it, so both stay valid until drop",
      );
      const context = { ...CONTEXT, primarySourceUrl: "https://example.com/primary" };

      // When
      const result = parse(text, context);

      // Then
      expect(result).toEqual({
        _tag: "Issues",
        issues: [
          {
            line: 1,
            message:
              "primarySource must be the resource marked (primary) in RESOURCES.md: https://example.com/primary.",
          },
        ],
        warnings: [
          {
            line: 12,
            message: "Quiz options have clearly different lengths. Make them similar.",
          },
        ],
      });
    });
  });
});

describe("parseDraft", () => {
  describe("given the lesson cut halfway through the quiz's body", () => {
    it("should give the frontmatter and the prose before it", () => {
      // Given
      const text = cutAfter(16);

      // When
      const draft = parseDraft(text);

      // Then
      expect(draft).toEqual({ frontmatter: Option.some(FRONTMATTER), blocks: [PROSE] });
    });
  });

  describe("given the lesson cut before the frontmatter closes", () => {
    it("should give nothing yet", () => {
      // Given
      const text = cutAfter(4);

      // When
      const draft = parseDraft(text);

      // Then
      expect(draft).toEqual({ frontmatter: Option.none(), blocks: [] });
    });
  });

  describe("given the lesson cut inside the freeform, after its inner fence closed", () => {
    it("should give the blocks before the freeform", () => {
      // Given
      const text = cutAfter(34);

      // When
      const draft = parseDraft(text);

      // Then
      expect(draft).toEqual({
        frontmatter: Option.some(FRONTMATTER),
        blocks: [PROSE, QUIZ, CODE],
      });
    });
  });

  describe("given the lesson cut on a closing fence shorter than its opening one", () => {
    it("should leave the freeform out", () => {
      // Given
      const text = `${LINES.slice(0, 34).join("\n")}\n\`\`\``;

      // When
      const draft = parseDraft(text);

      // Then
      expect(draft).toEqual({
        frontmatter: Option.some(FRONTMATTER),
        blocks: [PROSE, QUIZ, CODE],
      });
    });
  });

  describe("given the lesson still being written, ending in prose", () => {
    it("should hold the last prose back, since more of it may come", () => {
      // Given
      const text = `${LESSON}\nThat is all.\n`;

      // When
      const draft = parseDraft(text);

      // Then
      expect(draft.blocks).toEqual([PROSE, QUIZ, CODE, FREEFORM, CUSTOM]);
    });
  });

  describe("given the lesson written whole, ending in prose", () => {
    it("should give that last prose too", () => {
      // Given
      const text = `${LESSON}\nThat is all.\n`;

      // When
      const draft = parseDraft(text, { complete: true });

      // Then
      expect(draft.blocks).toEqual([
        PROSE,
        QUIZ,
        CODE,
        FREEFORM,
        CUSTOM,
        new ProseBlock({ markdown: "That is all." }),
      ]);
    });
  });

  describe("given the whole lesson", () => {
    it("should give every block", () => {
      // Given
      const text = LESSON;

      // When
      const draft = parseDraft(text);

      // Then
      expect(draft).toEqual({
        frontmatter: Option.some(FRONTMATTER),
        blocks: [PROSE, QUIZ, CODE, FREEFORM, CUSTOM],
      });
    });
  });
});
