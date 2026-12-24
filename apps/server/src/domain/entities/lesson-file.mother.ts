import { LessonNumber } from "@dojo/api-schema";
import { LessonFile } from "./lesson-file.entity";

/** The spec's example lesson, as a first lesson. */
export const EXAMPLE = [
  "---",
  "title: Ownership and borrowing",
  "objective: Predict when a value moves and when it is borrowed.",
  "duration: 15",
  "primarySource:",
  "  title: The Rust Book, ch. 4",
  "  url: https://doc.rust-lang.org/book/ch04-00-understanding-ownership.html",
  "---",
  "Plain Markdown is a `prose` block, with $x^2$ in it.",
  "",
  "```quiz id=w1",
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
  "```",
  "",
].join("\n");

export function create(
  overrides: Partial<ConstructorParameters<typeof LessonFile>[0]> = {},
): LessonFile {
  return new LessonFile({
    number: LessonNumber.make(1),
    fileName: "0001-ownership.md",
    text: EXAMPLE,
    ...overrides,
  });
}
