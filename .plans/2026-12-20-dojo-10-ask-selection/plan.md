# Plan for asking about a selection

## Scope

The learner asks about what they read. Selecting text in a lesson or a Dojo view shows "Ask about this" with ⌘L beside it. Either one drops the selection into the composer as a quote token where the cursor is. A token shows the start of its passage, and hovering it shows the whole passage and where it came from. The message keeps its tokens when sent, and the tutor receives each passage inline, tagged with its source.

From a finished lesson, asking switches the chat to the live session with the passage in the composer, and the finished lesson stays in the centre. ⌘L with nothing selected focuses the composer.

This is the tenth of eleven stacked plans. Its branch starts from plan 09's (`dojo-switcher`).

## Out of scope

- `dojo.ask(text)` from a `custom` block, and "Tell your tutor" on a broken one: plan 11's `task-3`.
- Passages from the chat itself: the chat offers no "Ask about this".

## Constraints

- A message in the domain is `ReadonlyArray<TextSegment | PassageSegment>`, with `TextSegment = { _tag: "Text"; text }` and `PassageSegment = { _tag: "Passage"; text; source: PassageSource }`.
- `PassageSource` is `{ _tag: "LessonBlock"; lesson; blockId; label }` or `{ _tag: "View"; view: "mission" } | { _tag: "View"; view: "reference"; slug; title }`. `label` is what the lesson shows for the block: "text" for prose, or the block's type and panel number, as in "quiz 01".
- A passage is the selection's text as the page lays it out: each block on its own line, whitespace collapsed outside preformatted text such as code, which keeps its line breaks and indentation, and a practice panel's number and head left out. It is capped at 2000 characters, plus "…" past the cap. The cap applies to what the tutor receives, so it only stops a runaway selection; the tooltip scrolls to show it whole.
- A token shows the passage's first 28 characters, plus "…" past them.
- The session receives one text with each passage inline:
  - from a lesson, `<passage lesson="4" block="w1">let b = a; mueve el String</passage>`, with `block="prose"` for prose;
  - from a view, `<passage source="mission">…</passage>` or `<passage source="reference:ownership">…</passage>`.
  The passage's text is XML-escaped.
- The transcript stores the segments, so the sent message renders its tokens after a reload.
- The composer is Tiptap 3 with an inline atom node `passage`, rendered by a React node view (`docs/DESIGN.md:211`).

## Tasks

Numbered so each task follows everything it depends on. A task can start once everything in `Blocked by` is done.

| # | Task | Blocked by | Size | Why here |
| --- | --- | --- | --- | --- |
| 1 | [Ask about a selection in a lesson](task-1.md) | — | M | |
| 2 | [Ask from Dojo views and finished lessons](task-2.md) | 1 | S | adds sources and a chat switch to the passages task 1 builds |
