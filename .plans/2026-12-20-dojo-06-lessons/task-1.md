# Parse lesson files

A lesson's text turns into its frontmatter and its blocks, or into issues that each carry a line and a message, following every rule of the lesson file in the spec, plus warnings that don't block. A partial text, as the tutor writes it, turns into the blocks whose fence has already closed. Nothing on screen changes yet: publishing and the live draft both build on this.

## Acceptance criteria

Tested through `parse(text, context)` and `parseDraft(text)` in `lesson-parser.service.ts`.

- [ ] The spec's example parses whole. Example: `parse(<the lesson in docs/SPEC.md:109-150>, { hasEarlierLessons: true, references: [] })` gives `Valid` with:
  - the frontmatter `{ title: "Ownership and borrowing", objective, duration: 15, primarySource: { title: "The Rust Book, ch. 4", url } }`;
  - five blocks in order: `prose`, `quiz` (`id: "w1"`, `warmup: true`, `attempts: 1`, three options with the first correct), `code` (`language: "rust"`), `freeform` (`id: "f1"`, `mode: "code"`, `language: "rust"`, `solution` holding the inner fence), and `custom` (`id: "order"`, `answer: true`);
  - no warnings.
- [ ] Each rule broken gives an issue on its line. Example, each on its own variant of that lesson:
  - without `primarySource`: `{ line: 1, message: "The frontmatter needs primarySource, with title and url." }`
  - without any `quiz` or `freeform`: an issue saying a lesson needs at least one retrieval block
  - with `hasEarlierLessons: true` and no `warmup` on `w1`: an issue on `w1`'s fence line
  - with a second block `id=w1`: an issue on the second fence's line
  - with `warmup` on the `custom` block, or `answer` on the `quiz`: an issue on that fence's line
  - with two options `correct: true`: an issue on the quiz's fence line
  - with a quiz body that isn't valid YAML for its schema: an issue on the body line the YAML error points at
- [ ] Reference links must point to existing references. Example: prose with `[see](../reference/missing.md)` and `references: ["ownership"]` gives an issue on that line: "../reference/missing.md doesn't exist. Write the reference first, or remove the link."
- [ ] Uneven quiz options warn without blocking. Example: options of 8 and 40 characters give `Valid` with the warning `{ line: <the quiz's fence line>, message: "Quiz options have clearly different lengths. Make them similar." }`.
- [ ] Longer outer fences nest. Example: a 4-backtick `freeform` fence containing a 3-backtick fence parses as one `freeform` block, as in the spec's example.
- [ ] A fence that doesn't nest is an issue. Example: a 3-backtick `freeform` fence holding a 3-backtick fence gives an issue on the inner fence's opening line, and a fence that never closes gives one on its own line.
- [ ] A draft yields only closed blocks. Example: `parseDraft` on the spec's example cut halfway through the quiz's body gives `{ frontmatter: Some({ title: "Ownership and borrowing", … }), blocks: [prose] }`. Cut before the frontmatter closes, it gives `{ frontmatter: None, blocks: [] }`.

## Verification

- `npm test -- lesson-parser` covers every criterion

## Constraints

- The plan's Constraints on the lesson file and the warning threshold.
- The service uses `remark-parse`, `remark-frontmatter` and `yaml`, so fences follow CommonMark and every issue points at its source line, 1-based.
- The info string carries only the type, `id=<id>` and the flags `warmup` and `answer`. Anything else in it is an issue.
- A fence with any other language is a `code` block, except `mermaid`, which stays inside `prose` as a diagram.
- Plain Markdown between fences is one `prose` block per run.
- The service is pure: the context (`hasEarlierLessons`, `references`) comes from the caller.

## Interfaces

- Produces `parse(text: string, context: { hasEarlierLessons: boolean; references: ReadonlyArray<string> }): Valid<{ frontmatter: LessonFrontmatter; blocks: ReadonlyArray<Block>; warnings: ReadonlyArray<Issue> }> | Issues`, for `task-3`.
- Produces `parseDraft(text: string): { frontmatter: Option<LessonFrontmatter>; blocks: ReadonlyArray<Block> }`, for `task-4`.
- Produces the `Block` union (`ProseBlock`, `CodeBlock`, `QuizBlock`, `FreeformBlock`, `CustomBlock`), with schemas in `apps/server/src/domain/entities/`, for `task-3`, `task-4`, plan 07 and plan 11.

## Reading context

- `docs/SPEC.md:105-167` shows the lesson file, its info string, the validation rules and the warning.
- `docs/SPEC.md:214-235` shows each block type's fields.
- `docs/DESIGN.md:69` shows the parser's design.

## Files affected

- `apps/server/src/domain/services/lesson-parser.service.ts`, `lesson-parser.service.test.ts`
- `apps/server/src/domain/entities/block.entity.ts`, `lesson-frontmatter.entity.ts`
- `apps/server/src/domain/value-objects/block-id.vo.ts`, `lesson-number.vo.ts`, and their tests

## Blocked by

none
