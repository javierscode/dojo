# Plan for the Dojo switcher

## Scope

The learner keeps several Dojos and moves between them. The switcher card in the sidebar opens a menu:
- the active Dojos, each with its monogram, name, phase and turn;
- "Archived", collapsed, with the archived Dojos;
- "New Dojo" (⌘N) and "Settings" (⌘,).

Switching Dojos leaves every tutor running. A badge on the switcher counts the other Dojos waiting on the learner.

A Dojo can be archived from the menu with no confirmation. A toast offers Undo for 6 seconds, and ⌘Z undoes while it shows. Archiving stops the tutor's turn and keeps every file. Restoring brings the Dojo back as it was, and its session reopens the next time it is used.

This is the ninth of eleven stacked plans. Its branch starts from plan 08's (`lesson-history`).

## Out of scope

- Deleting a Dojo, or renaming one: not in the MVP.
- Undo restoring the stopped turn: Undo restores the Dojo, not the turn (`docs/SPEC.md:66`).

## Constraints

- The archived flag lives in `dojo.json` as `"archived": true`. A Dojo without the field is active.
- The channels are `dojo.archive` and `dojo.restore`, both taking `{ dojoId }`.
- `listDojos` gives every Dojo, archived ones included, each as `{ id, name, phase, turn, archived }`, newest first.
- The turn shows as a violet dot when it is the learner's turn, and as a spinner when the tutor is working.
- Strings come from `docs/prototypes/sidebar.html`: "Switch Dojo", "Archived", "New Dojo", "Settings", "Archive", "Restore", "Undo", "Undo (⌘Z)", "<n> other Dojos are waiting for you", "1 other Dojo is waiting for you".
- Esc and a click outside close the menu.

## Tasks

Numbered so each task follows everything it depends on. A task can start once everything in `Blocked by` is done.

| # | Task | Blocked by | Size | Why here |
| --- | --- | --- | --- | --- |
| 1 | [Switch between Dojos](task-1.md) | — | M | |
| 2 | [Archive and restore Dojos](task-2.md) | 1 | M | adds rows and actions to the menu task 1 builds |
