# Plan for the Dojo views

## Scope

The tutor's files become views inside the app, never shown as files. Each time the tutor writes `MISSION.md`, `RESOURCES.md`, a learning record or a reference, the app checks it against its contract and returns any issue to the tutor within the same turn, then reads it again and refreshes its view. When the first valid mission lands, the interview moves from the centre to the chat column and the centre becomes the Dojo's Overview, with the Mission tile flashing once. The Dojo takes the mission's heading as its name. The Overview's tiles say what is coming and fill in as the tutor writes. The sidebar lists Overview, Mission, Resources, Learning records and References, each a full page, dimmed until its file exists. Each view ends with a note that the tutor keeps it up to date and that changes go through the chat.

This is the fifth of eleven stacked plans. Its branch starts from plan 04's (`session-control`).

## Out of scope

- "Updated after lesson N" on views: left out of the MVP.
- The Overview's lesson tile and the lessons in the sidebar: plan 06 (`lessons`).
- Checking that the primary resource matches the lessons' primary source: plan 06's `task-3`, once lessons exist.
- "Ask about this" on views: plan 10 (`ask-selection`).
- KaTeX and Mermaid in Markdown: plan 06's `task-3`. Views render GFM only until then.

## Constraints

- New channels: `files.getMission`, `files.getResources`, `files.listLearningRecords`, `files.listReferences`, `files.getReference`.
- New event on the `dojo` topic: `DojoFileChanged { dojoId, seq, file: "mission" | "resources" | "learning-records" | "references" }`. The client invalidates that file's query keys on it.
- The contracts are `docs/SPEC.md:169-212`'s.
  - Each contract service is pure, in `apps/server/src/domain/services/`, and turns a file's text into either its structured value or a list of issues `{ line: number; message: string }`.
  - The `PostToolUse` hook and the views use the same contract.
- The `PostToolUse` hook returns issues in the output that `docs/DESIGN.md` § What the spike found names. It runs only on a successful `Write` or `Edit` to `MISSION.md`, `RESOURCES.md`, `learning-records/*.md` or `reference/*.md`, and returns nothing when the file meets its contract.
- An issue's text for the agent reads `<file> line <n>: <message>`, one issue per line.
- A file that breaks its contract shows in its view as plain Markdown, with the same read-only footer.
- The app learns about changes only from `FileWritten` events. There is no file watcher (`docs/SPEC.md:173`).
- View copy comes from `docs/prototypes/dojo-views.html` and `docs/prototypes/create-dojo.html`.
- Views render Markdown with `react-markdown` and `remark-gfm`. Links to `http`/`https` open in the system browser, and a relative link to `../reference/<slug>.md` opens the reader, as does `<slug>.md` or `./<slug>.md` inside a reference. Anything after `#` is ignored.
- Routes, as `docs/DESIGN.md:191-203` lists them:
  - `/dojos/$dojoId/` is the Overview;
  - `/dojos/$dojoId/mission`, `/resources` and `/records` are the other views;
  - `/dojos/$dojoId/references/$slug` is the reader, and `/dojos/$dojoId/references` lists the references.

## Tasks

Numbered so each task follows everything it depends on. A task can start once everything in `Blocked by` is done.

| # | Task | Blocked by | Size | Why here |
| --- | --- | --- | --- | --- |
| 1 | [Check the Dojo files the tutor writes](task-1.md) | — | M | prefactor: the contracts and the refresh every view reads through |
| 2 | [Move the interview aside once the mission is saved](task-2.md) | 1 | M | the Overview the other views hang off |
| 3 | [Show the Mission and Resources views](task-3.md) | 2 | M | |
| 4 | [Show learning records and references](task-4.md) | 3 | M | reuses task 3's read-only note and external-link port |
