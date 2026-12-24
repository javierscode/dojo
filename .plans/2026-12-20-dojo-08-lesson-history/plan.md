# Plan for lesson history

## Scope

Finished lessons stay readable, each with the conversation it came from. A finished lesson opens from the lesson list, read-only:
- each verdict is its block's footer;
- the closing section shows the date the lesson was finished, the verdict chips, the tutor's summary, and the learning records the lesson added, with a link to them.

The chat column follows the centre. With a finished lesson open, it shows that lesson's session read-only, and in place of the composer a bar:
- says the conversation is closed;
- shows the live session's turn;
- offers "Back to live chat".

In the live chat, the previous session folds into one row, "Lesson 1 conversation", that opens that lesson with its conversation.

This is the eighth of eleven stacked plans. Its branch starts from plan 07's (`lesson-cycle`).

## Out of scope

- "Ask about this" on a finished lesson, which switches the chat to the live session: plan 10's `task-2`.
- `custom` blocks reloading read-only: plan 11's `task-2`.

## Constraints

- `session.getTranscript` gains an optional `sessionId`. Without it, it reads the live session, as before. With it, it reads that session, which must belong to the Dojo.
- The tutor's summary is all the tutor says in the first turn it speaks in after its `give_feedback` call, one message per paragraph, sign-off included. That turn ends when the turn passes to the learner or a learner's message reaches the tutor, so a reply to the learner's "Thanks!" is never the summary. A session with no tutor message after `give_feedback` has no summary, and the "Your tutor's summary" block is left out.
- The learning records a lesson added are the records whose `lesson` is that lesson's number.
- Dates show as "<day> <Month>" in English ("20 December"), in the Mac's local time zone.
- Strings come from `docs/prototypes/past-lessons.html` and `docs/prototypes/lesson-cycle.html`.
- The chat column decides what to show from the route: a finished lesson's page shows that lesson's session, and every other page shows the live session.

## Tasks

Numbered so each task follows everything it depends on. A task can start once everything in `Blocked by` is done.

| # | Task | Blocked by | Size | Why here |
| --- | --- | --- | --- | --- |
| 1 | [Open a finished lesson with its conversation](task-1.md) | — | M | |
| 2 | [Fold earlier sessions into the live chat](task-2.md) | 1 | S | opens the view task 1 builds |
