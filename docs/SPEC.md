# Dojo: MVP spec (v0.1)

A personal Electron app for learning any topic with an agent. It is Matt Pocock's [`teach`](https://github.com/mattpocock/skills/blob/main/skills/productivity/teach/SKILL.md) skill with a native viewer: the agent writes lessons out of predefined blocks, and the app renders them, collects the learner's answers and hands them back to the agent. The learner never copies or pastes anything.

**Principle:** the app does only what the agent cannot: render, collect answers, validate. The agent manages the text files.

Vocabulary is in [GLOSSARY.md](GLOSSARY.md), the decisions behind this spec are in [adr/](adr/), and how it is built is in [DESIGN.md](DESIGN.md).

## Scope

**In:**

- Creating and archiving Dojos, and running the lesson cycle.
- The five block types.
- Claude as the only provider, behind a provider interface, with a provider and model selector.
- macOS.
- Stack: TypeScript, Effect, React, and shadcn/ui on Tailwind 4. The visual style is a shadcn theme, with `--success` and `--warning` added for feedback.

**Out:**

- Codex and other providers, which get only the interface and the selector entry.
- Notifications, scheduled review, levels and an end state. The warm-up covers review.
- Running the learner's code.
- Editing the Dojo's files from the app.
- `Bash` and an approval UI.
- Sync, distribution and signing.

## Storage

The disk is the source of truth ([ADR](adr/2026-12-18-disk-is-the-source-of-truth.md)). Each Dojo is one folder under a fixed, hidden root. The learner never sees files or folders.

```
<userData>/dojos/<id>/
  MISSION.md                  # agent
  RESOURCES.md                # agent
  NOTES.md                    # agent, never shown
  learning-records/NNNN-*.md  # agent
  reference/<slug>.md         # agent
  lessons/NNNN-*.md           # agent
  .dojo/                      # app only; the agent may read it
    dojo.json                 # creation time (createdAt), live session (native id), lesson proposal, last model and effort used, archived flag, whether the mission was saved
    lessons/NNNN-*.json       # published flag, finished flag, answers, UI state, quiz history, feedback
    sessions/<id>.jsonl       # normalized transcript per session
```

The app lists Dojos by reading the root, and there is no registry. A Dojo's display name comes from the heading of its `MISSION.md`; until the mission exists, the app shows the topic the learner typed.

## Agent

- **Provider:** Claude through the Claude Agent SDK, behind a provider interface: start or resume a session, send a message, stream normalized events ([ADR](adr/2026-12-18-provider-interface-with-claude-only.md)).
- **Model and effort:** chosen in the composer and changeable mid-session. A new session inherits the Dojo's last model and effort. The list comes from the SDK (`supportedModels()`), which answers with what the running Claude CLI knows, and so do each model's effort levels (`supportedEffortLevels`). "Default" sends no level, so the model uses its own. A session starts with the `effort` option, and a mid-session change goes through `setModel()` or `applyFlagSettings({ effortLevel })`, from the tutor's next turn.
- **Auth:** an API key (stored with Electron's `safeStorage`) or the existing Claude Code login. Neither is the default; the learner picks one on first run, as in T3 Code. The app checks a connection before using it: that a Claude Code login exists on this Mac, or that the key answers a test call. Credentials are passed explicitly, because a Finder-launched app does not inherit the shell's environment. When the learner switches, the app resumes the live session with the new credentials, so the tutor uses them from its next turn.
- **Claude CLI:** the learner's own `claude` when it is at least as new as the one Dojo ships, so new models show up without a Dojo release; otherwise the shipped one. When it updates itself while Dojo is open, a live session is resumed on the new version at the tutor's next turn, so the model named is the one that answers. Dojo runs it unmodified, and the CLI keeps its own login: Dojo never reads or stores the login's tokens.
- **System prompt:** `teach`, adapted to publishing blocks. It drops `assets/` and HTML lessons, and keeps the mission, resources, learning records, references and `NOTES.md`.
- **Isolation:** the session runs with `cwd` set to the Dojo folder and `settingSources: []`, so the learner's own `~/.claude` never loads.
- **Tools:**
  - From the SDK: `Read`, `Write`, `Edit`, `Glob`, `Grep`, `WebSearch` and `WebFetch`. They run with no approvals.
  - From the app: `propose_lesson`, `publish_lesson` and `give_feedback`.
  - A `PreToolUse` hook keeps the agent inside its Dojo folder. `Read`, `Glob` and `Grep` are denied outside it, so a prompt injected through a fetched page can't read the learner's files or other Dojos. Writes are denied outside it and inside `.dojo/`, which the agent may only read.
  - There is no `Bash`.
- **App tools transport:** a local MCP server over HTTP with a token per session, as T3 Code does, so any future provider can reach the same tools.
- **History:** the app writes its own transcript to `.dojo/sessions/` and shows chat history only from it. It resumes the live session by its native id. If the provider has lost that transcript, the app opens a fresh session and injects the stored history.
- **Running and failing:**
  - Every Dojo's live session keeps running while the learner is in another Dojo. The switcher's badge counts the Dojos waiting on the learner.
  - When a turn fails for any reason other than auth (a usage limit, a lost connection, an SDK crash), it ends there, and the chat says so in plain words ("You've hit your usage limit until 18:00", "Lost connection") with "Try again", which resumes the session. Answers are kept and the composer stays enabled. Auth failures go through Reconnect (see Connecting Claude).
  - Quitting while a tutor works asks first ("2 tutors are still working. Quit anyway?"). On the next launch each session resumes, and a cut turn is marked "Stopped when Dojo quit". A message still queued when the app quits, whether the tutor was working or a failed turn held it, stays queued: it can still be deleted, and goes with the next turn the learner starts, by writing or with "Try again".
  - Archiving a Dojo stops its tutor's turn first. Undo restores the Dojo, not the turn.

### App tools

**`propose_lesson({ title, objective, duration, warmup })`.** The agent calls it when it proposes the session's lesson, before writing it. `warmup` says in a sentence what the warm-up covers, and is required when the Dojo has earlier lessons. The app validates the fields, keeps the proposal in `dojo.json`, and shows it as the lesson "Being agreed" and in the Overview's lesson tile. Agreeing happens in the chat; calling it again replaces the proposal, and publishing the lesson ends it. Once the session has published its lesson, the app rejects a new proposal: the next lesson is agreed in a new session.

**`publish_lesson({ path })`.** The app validates the file and returns every error in the tool result, so the agent can fix the file and call again. While the agent writes the file, the app shows it as a read-only draft, built live from the `Write` call's input as the SDK streams it (`includePartialMessages`). When validation passes, the lesson becomes answerable. A session publishes one lesson. It may republish that lesson until the learner finishes it, and answers are kept by block `id`; a removed `id` drops its answer.

**`give_feedback({ items: [{ blockId, verdict, comment }] })`.** `verdict` is `correct`, `partial` or `incorrect`. The app stores the feedback in `.dojo/` and shows it as the footer of each answered block. The agent also sums it up in the chat. Calling it moves the Dojo to `ready`.

### Messages the app sends to the session

- **Kickoff:** sent when a session opens. It carries today's date and the date of the last lesson. The first session also carries the topic the learner typed. Every later session starts with the agent proposing the next lesson from the learning records, through `propose_lesson`.
- **Finish:** sent when the learner presses "I'm done". It carries every answer-holding block by `id`:
  - `quiz`: the sequence of options chosen, and whether the learner got it right.
  - `freeform`: the text, and whether the solution was revealed.
  - `custom` marked `answer`: its `answer`.
  - Blocks left blank are marked unanswered.
- **Question:** a message with passages in it. A passage comes from a text selection ("Ask about this" or <kbd>⌘L</kbd>) or from `dojo.ask(text)`. The app inserts it into the composer as a quote token where the cursor is, and the learner writes around it and sends the message. The session receives each passage where it stands in the text, with its lesson and block. Selection works in lessons and in the Dojo views. A question about an earlier lesson goes to the live session.

## Phase and turn

A Dojo has one live session. Its **phase** is derived from what the app already sees, and never stored:

```
planning ──publish_lesson──▶ studying ──"I'm done"──▶ reviewing ──give_feedback──▶ ready
   ▲                                                                                │
   └──────────────────────────── "Next lesson" (new session) ◀──────────────────────┘
```

| Phase | Condition |
|---|---|
| `planning` | The live session has no published lesson yet. This covers agreeing the topic and writing the lesson, plus the mission interview and resources in the first session. |
| `studying` | The lesson is published and not finished. |
| `reviewing` | The lesson is finished and has no feedback yet. |
| `ready` | Feedback is given. "Next lesson" is available once it is the learner's turn. |

The **turn**, whether the agent is working or waiting for the learner, is shown independently. The Dojo switcher shows them together, as in "Studying, your turn", and its menu shows each Dojo's phase with a turn marker.

## Lesson file

Lessons are Markdown with YAML frontmatter, published by tool ([ADR](adr/2026-12-18-agent-writes-lesson-files-and-publishes-by-tool.md)).

`````md
---
title: Ownership and borrowing
objective: Predict when a value moves and when it is borrowed.
duration: 15            # minutes, estimated
primarySource:
  title: The Rust Book, ch. 4
  url: https://doc.rust-lang.org/book/ch04-00-understanding-ownership.html
---

Plain Markdown is a `prose` block.

```quiz id=w1 warmup
question: What does `let b = a;` do to a `String` named `a`?
attempts: 1
options:
  - text: Moves it, so `a` is invalid
    correct: true
    explanation: String is not Copy, so the value moves.
  - text: Copies it, so both stay valid
  - text: Borrows it until `b` drops
```

```rust
fn main() { let s = String::from("hi"); }
```

````freeform id=f1
mode: code
language: rust
prompt: Write a function that takes a `&str` and returns its length.
solution: |
  ```rust
  fn len(s: &str) -> usize { s.len() }
  ```
````

```custom id=order answer
<div id="app"></div>
<script>/* uses dojo.answer, dojo.setAnswer, dojo.state, dojo.setState, dojo.readOnly, dojo.ask */</script>
```
`````

**The fence's info string** carries only the type, `id` and two flags: `warmup` on a retrieval block, and `answer` on a `custom` block that records an answer. Everything else goes in the body. A body that contains fences uses a longer outer fence.

**Validation rules:**

- The frontmatter has `title`, `objective`, `duration` and `primarySource` (`title`, `url`).
- At least one retrieval block exists (`quiz` or `freeform`).
- When the Dojo has earlier lessons, the first retrieval block is marked `warmup`.
- `quiz`, `freeform` and `custom` blocks have an `id`, unique within the lesson.
- `warmup` appears only on `quiz` and `freeform`, and `answer` only on `custom`.
- Each block's body matches its type's schema.
- Every fence closes, and a fence whose body holds a fence of the same character is longer than it.
- A `quiz` has exactly one correct option.
- Every link to `../reference/` points to an existing reference.

**Warning, not blocking:**

- Quiz options of clearly different lengths. The system prompt asks for similar lengths and gives no clue through order or formatting.

## Dojo files

The Dojo views read the agent's other files, so each has a contract. A `PostToolUse` hook validates a file after every `Write` or `Edit` to it and returns the errors to the agent, which fixes the file in the same turn, as with `publish_lesson`. A file that still breaks its contract shows in its view as plain Markdown. `NOTES.md` has no contract.

The app learns about changes from the same tool events: when a `Write` or `Edit` to one of these files succeeds, it reads the file again and updates its view. There is no file watcher, since the agent is the only writer and has no `Bash`. "Mission saved" is the first `MISSION.md` that meets its contract, and the Overview's tiles fill in as each file lands. Only lessons build up live as they are written.

````md
<!-- MISSION.md -->
# Rust para firmware en ESP32        ← the Dojo's name
Why the learner wants this, in one or more paragraphs.
## Success looks like
- …
## Constraints
- …
## Out of scope
- …

<!-- RESOURCES.md -->
# Resources
## To learn from
- [The Rust Book, ch. 4–10](https://doc.rust-lang.org/book/) (primary): why it is here and how to use it.
## People to ask
- [Rust Embedded on Matrix](https://matrix.to/#/#rust-embedded:matrix.org): …
## Still missing
A paragraph on what the tutor couldn't find yet.

<!-- learning-records/0007-asignar-un-string.md -->
---
kind: corrected       # understood | prior | corrected | mission
lesson: 2             # the lesson it came from; omitted for the mission interview
supersedes: 5         # optional: the number of an earlier record this one replaces
---
# Asignar un String no lo copia
What the learner showed, in a short paragraph.

<!-- reference/ownership.md -->
# Ownership cheat sheet
Any Markdown.
````

- **Mission:** the three sections are required, in that order. The heading is the Dojo's name.
- **Resources:** the three sections are required, and "Still missing" may say there is nothing missing. Exactly one resource is marked `(primary)`, and it matches the primary source of the lessons. Each resource links to a web page (http or https). "People to ask" may also say something in prose, such as why there is no one to ask, and the view shows it under the heading.
- **Learning records:** named `NNNN-<slug>.md`, numbered like lessons, and never edited once written and meeting their contract; one the app still reports issues with can be written again to fix them. A record is superseded when a later one names it in `supersedes`. The Past lessons view lists the records whose `lesson` is that lesson.
- **References:** named `<slug>.md` (lowercase letters, digits and dashes); a title, then any Markdown. A lesson links to one with a relative link (`../reference/ownership.md`), and another reference with `ownership.md`; either opens it in the reader, whatever anchor follows `#`. `publish_lesson` rejects a link to a reference that doesn't exist.

## Blocks

| Block | Behaviour |
|---|---|
| `prose` | Markdown: GFM, KaTeX (`$…$`, `$$…$$`) and Mermaid. A ` ```mermaid ` fence renders as a diagram, not as code. |
| `code` | Fenced code, highlighted with Shiki. |
| `quiz` | One correct option, corrected the moment the learner picks. `attempts` is set by the agent (default 1), and the tries left show as dots in the block's head. A wrong pick turns red with a cross, can't be picked again, and explains nothing yet, so the next try is pure recall. The app records every option chosen. The correct option and the explanations (per option, or general) appear once the learner is right or runs out of attempts, and the head says "Got it", "Got it on try 2" or "Missed" ([prototype](prototypes/quiz-attempts.html)). |
| `freeform` | A free answer in three modes: `recall` (a short field), `write` (a Markdown text area) or `code` (an editor highlighted by `language`, never run). The agent's solution unlocks only once the learner has written something, and revealing it freezes the answer. |
| `custom` | Agent-written HTML in a sandboxed iframe (`allow-scripts`, no `allow-same-origin`), with unrestricted network access so it can load libraries from CDNs. The app injects its theme (color, type and spacing variables for light and dark, plus base element styles), which the HTML may override. Its look follows its role. A block marked `answer` is a practice panel like a quiz: numbered, with "Interactive" and its status ("Not answered", "Answered", "Read-only") in the head. A block without it only shows something, so it is a figure: a plain card with an "Interactive figure" caption and Reload, unnumbered. A web link the learner clicks in it opens in the system browser, and the app's shortcuts (<kbd>⌘B</kbd>, <kbd>⌥⌘B</kbd>, <kbd>⌘L</kbd>, <kbd>⌘↵</kbd> and <kbd>⌘.</kbd>) work while the focus is in it, unless the block handles them itself. The iframe reports its height and the block grows to fit, with no inner scroll; while it loads, a skeleton holds the last known height. If it throws, grows past 5000px (as content sized in `vh` does, since it grows with the frame) or doesn't report within a few seconds, the block says it didn't load, shows the error, and offers Reload and "Tell your tutor", which inserts the error into the composer as a passage from that block ([prototype](prototypes/custom-block.html)). |

### `custom` API

```ts
dojo.answer: unknown            // the learner's answer: restored on load, sent on finish, frozen
dojo.setAnswer(value): void     // throws when readOnly or when the block isn't marked `answer`
dojo.state: unknown             // UI state (active tab, slider): restored on load, never sent
dojo.setState(value): void      // still works when readOnly
dojo.readOnly: boolean          // true once the lesson is finished, on blocks marked `answer`
dojo.ask(text): void            // inserts text into the composer as a passage from this block
```

When the learner finishes, the app reloads every `custom` block marked `answer` with `readOnly` set to `true`, and shows the tutor's feedback as its footer. A figure records nothing, so it stays live. Each block is self-contained, and there is no shared `assets/` folder, so a finished lesson always renders as it did.

## Lesson lifecycle

- **Draft:** while the agent writes the file, each block appears once its fence closes. Nothing can be answered until the lesson is published.
- **In progress:** answers and UI state are saved continuously, so the learner can leave and resume.
- **Finished:**
  - The learner presses "I'm done", allowed with blocks left blank.
  - Every answer freezes, and the lesson becomes read-only, with the feedback as each block's footer.
  - Practising again is the job of later lessons' warm-ups.

## UI

- **Language:** the UI is in English. Lesson content is in whatever language the learner speaks to the agent.
- **Sidebar and the Dojo switcher** ([prototype](prototypes/sidebar.html)):
  - The sidebar belongs to the open Dojo. Its header is the switcher: a card with the Dojo's monogram, its name on up to two lines, and its phase and turn. The turn marker is a violet dot when it is the learner's turn and a spinner while the tutor works.
  - A badge on the switcher's corner counts the other Dojos where it is the learner's turn.
  - Each Dojo has a monogram tile: the first letter of its name, on a hue the app derives from the Dojo's id.
  - Below the switcher come the Dojo's views, then its lessons. There is no "This Dojo" label.
  - Clicking the switcher opens a menu with every Dojo, each with its phase and turn, then "Archived", then "New Dojo" (<kbd>⌘N</kbd>) and "Settings" (<kbd>⌘,</kbd>). <kbd>Esc</kbd> or a click outside closes it.
  - Hovering a Dojo in the menu shows Archive in place of its phase. Archiving needs no confirmation: the Dojo leaves the list, and a toast offers Undo (<kbd>⌘Z</kbd>).
  - "Archived" is collapsed by default. Hovering an archived Dojo shows Restore. Archiving keeps every file, and restoring brings the Dojo back as it was.
- **Connecting Claude** ([prototype](prototypes/first-run.html)):
  - Settings is one panel, docked as a right-hand column. In a Dojo it takes the chat's place while open, so the lesson stays in view. Its only section in the MVP is "Claude".
  - On first launch the app opens on the launcher, locked ("Connect Claude first", no model yet), with the panel beside it and no way to close it. It offers "Claude Code login" and "API key", neither preselected. Continue unlocks the launcher.
  - <kbd>⌘,</kbd>, "Settings" in the switcher's menu, and Dojo › Settings… in the app menu open and close the panel. <kbd>Esc</kbd> closes it.
  - The connection in use is marked "In use". Choosing the other one applies it as soon as its check passes ("Found on this Mac", or "The key works. Saved encrypted on this Mac."). A failed check changes nothing. While a check runs, the choice is locked, so the method that ends up in use is the one on screen. There is no Save button.
  - When a session fails to authenticate, the chat says so in plain words, keeps every answer, disables the composer and offers "Reconnect". Reconnect opens the panel with the problem on top, and the panel closes itself once a check passes.
- **Creating a Dojo** ([prototype](prototypes/create-dojo.html)):
  - With no Dojo yet, the switcher's place holds a "New Dojo" card.
  - The empty state and "New Dojo" (<kbd>⌘N</kbd>, or in the switcher's menu) are one launcher: a large "What do you want to learn?" box in the centre column. <kbd>↵</kbd> starts the Dojo.
  - The mission interview fills the centre column at reading width, with the chat column closed.
  - When the tutor saves the mission, the conversation moves to the chat column and the centre becomes the Overview, with the mission already in it. The move takes under a second, and the mission tile flashes once to show where it went. With reduced motion, the switch is immediate.
  - While the Dojo is planning, the Overview's tiles say what is coming and fill in as the tutor writes: the resources, then the lesson 1 proposal. Once the learner agrees, lesson 1 opens in the centre as a draft and builds up live, as every later lesson does.
  - Views that don't exist yet are dimmed in the sidebar.
  - The chat shows tool activity as quiet lines in plain words ("Mission saved", "Reading Tartine Bread, chapter 2"), never file names.
  - The tutor's messages render as Markdown, as the Dojo views do; the learner's show as typed.
- **Dojo views:** read-only, and integrated in the app, never shown as files ([prototype](prototypes/dojo-views.html)):
  - **Overview:** the page a Dojo opens on. It shows the mission and its success criteria, the latest three learning records, and tiles for resources and references, each with "See all".
  - **Mission:** read like a document, with "Success looks like", "Constraints" and "Out of scope".
  - **Resources:** grouped into "To learn from", "People to ask" and "Still missing". The primary source is labelled.
  - **Learning records:** cards with the kind, the source lesson and the number, filterable by kind. Superseded records are dimmed and struck through.
  - **References:** a list that opens each document in a reader.
  - **Lessons:** the lesson list.
  - The sidebar lists Overview, Mission, Resources, Learning records and References under the switcher. Each view is a full page in the centre column.
  - Each view ends with a note that the tutor keeps it up to date and that changes go through the chat. Selecting text offers "Ask about this", as in lessons.
- **Lesson cycle** ([prototype](prototypes/lesson-cycle.html)):
  - The lesson ends with a closing section after the last block. It shows how many blocks are answered, then "I'm done" (<kbd>⌘↵</kbd>).
  - "I'm done" asks for confirmation and says how many blocks are blank.
  - While the tutor reviews, each answer-holding block shows "Waiting for your tutor's feedback" as its footer, and the closing section shows the review in progress.
  - Once feedback is in, each footer becomes the verdict. Blank blocks show "Not answered". The closing section shows one chip per verdict with its count, which scrolls to a block with that verdict, and "Next lesson". The tutor also sums up in the chat.
  - "Next lesson" waits for the learner's turn. While the tutor still writes the learning records and its summary after `give_feedback`, the button is disabled and the closing section says "Your tutor is updating your learning records", so the next session always reads them complete.
  - "Next lesson" opens the next lesson at once, as "Being agreed", with a placeholder for its blocks. The tutor's proposal (title, objective, duration and what the warm-up covers) fills in when it calls `propose_lesson`. The lesson list shows it with a turn marker.
  - Once the learner agrees in the chat, the page turns into the draft: the real title, then each block as it is written, read-only, with "Your tutor is writing" at the end. Publishing makes it answerable.
  - The new session's chat folds the previous session into one row, "Lesson 3 conversation", that opens lesson 3 with its session beside it.
- **Past lessons** ([prototype](prototypes/past-lessons.html)):
  - A finished lesson opens from the lesson list, read-only, with each verdict as its block's footer.
  - Its closing section shows the date it was finished, the verdict chips, the tutor's summary and the learning records it added, with a link to them.
  - The chat column follows the centre. With a finished lesson open, it shows that lesson's session, read-only: "Lesson 3 conversation" in the header, labelled "Read-only".
  - In place of the composer, a bar says the session is closed, shows the live session's turn, and offers "Back to live chat", which reopens the live lesson and its chat.
  - Selecting text in a finished lesson offers "Ask about this". It switches the chat column to the live session, with the passage in the composer, and the finished lesson stays in the centre.
- **Asking about a selection** ([prototype](prototypes/ask-selection.html)):
  - Selecting text in a lesson or a Dojo view shows "Ask about this", with <kbd>⌘L</kbd> beside it.
  - Either one inserts the selection into the message as a quote token where the cursor is, then puts the cursor after it. Each <kbd>⌘L</kbd> adds another token, so one message can ask about several passages. <kbd>⌫</kbd> removes a token like a character.
  - A token shows the start of its passage. Hovering it shows the whole passage, with its lesson and block, scrolling when it is long. A passage holds up to 2000 characters, and a longer selection is cut there with "…". It keeps each block on its own line and code's line breaks and indentation, and leaves out a practice panel's number and head. The sent message keeps the tokens in place.
  - The passage stays tinted until the message is sent, while its page stays open.
  - <kbd>⌘L</kbd> with nothing selected only focuses the composer.
- **Main screen:** three columns: the sidebar, the lesson and the chat ([prototype](prototypes/main-screen.html)).
  - The sidebar hides with <kbd>⌘B</kbd> or its button, leaving the lesson and the chat.
  - The chat hides with <kbd>⌥⌘B</kbd> or its button, to focus on the lesson. Hiding both leaves the lesson alone at reading width.
  - A hidden side's show button moves to the lesson's title bar: the sidebar's after the traffic lights, the chat's at the right. With the chat hidden, the title bar also shows the turn.
  - Asking about a selection reopens the chat when it is hidden.
  - The chat column shows the live session, with the phase and the turn in its header. Only one session per Dojo is live.
  - With a finished lesson in the centre, the chat column shows that lesson's session instead, read-only (see Past lessons).
  - The composer holds the provider and model selector: one chip naming the model and its effort ("Sonnet 5.5 High"), opening one menu with the models and, under them, the effort as a row of segments with "Reset to default". A model without effort shows no row. Picking either keeps the menu open; during the tutor's turn it says the change applies from its next turn ([prototype](prototypes/model-effort.html)).
  - The composer stays enabled while the tutor works. A message sent then shows in the thread as "Queued", can be deleted until it goes, and reaches the tutor when its turn ends. Meanwhile the send button becomes Stop (<kbd>⌘.</kbd>), which interrupts the turn through the SDK: what the tutor already wrote stays, and a queued message goes at once. Stopping a lesson mid-write drops its draft, since the file was never written.
- **Visual style:** Iris, a shadcn theme ([prototype](prototypes/visual-style.html)).
  - Warm neutrals, a violet primary, and a 0.75rem radius.
  - Type: SF Pro for the interface and headings, New York for reading, and SF Mono for code.
  - Practice blocks are tinted panels numbered in the margin. Quiz options can be answered with 1, 2 or 3.
  - Feedback is the block's footer: full width, tinted with `--success`, `--warning` or `--destructive`, with an icon, the verdict and the comment. It has no badge and no side rule.
  - Code is highlighted by Shiki (Catppuccin Latte and Mocha), including while writing in a `freeform` code block.
  - The window uses a `hiddenInset` title bar, with the Dojo switcher under the traffic lights.

- **Keyboard shortcuts:** every control that has one shows it in its tooltip, next to the label.

  | Shortcut | Action |
  |---|---|
  | <kbd>⌘B</kbd> | Show or hide the sidebar |
  | <kbd>⌥⌘B</kbd> | Show or hide the chat |
  | <kbd>⌘N</kbd> | New Dojo |
  | <kbd>⌘,</kbd> | Open or close Settings |
  | <kbd>⌘Z</kbd> | Undo archiving a Dojo, while its toast shows |
  | <kbd>⌘↵</kbd> | I'm done, on a lesson in progress |
  | <kbd>⌘L</kbd> | Ask about the selection; with nothing selected, focus the composer |
  | <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd>… | Answer the next unanswered quiz, when no text field has focus |
  | <kbd>↵</kbd> | Send the message, or queue it while the tutor works |
  | <kbd>⌘.</kbd> | Stop the tutor's turn |
  | <kbd>⇧↵</kbd> or <kbd>⌥↵</kbd> | New line in the message |
  | <kbd>Tab</kbd> | Indent in a `freeform` code editor |
  | <kbd>Esc</kbd> | Close the model menu, the Dojo switcher's menu, Settings or a confirmation |

The HTML files in [prototypes/](prototypes/) are the design record: each keeps the chosen option, with the decision and the options not taken.

## Flows

1. **Create a Dojo:**
   1. The learner types a topic in the launcher.
   2. The app creates the folder and opens the first session with the kickoff. The conversation fills the centre column.
   3. The agent interviews the learner for the mission and writes `MISSION.md`. The conversation moves to the chat column and the centre shows the Overview.
   4. The agent finds resources and writes `RESOURCES.md`.
   5. The agent proposes lesson 1 (`propose_lesson`), agrees it with the learner and publishes it.
2. **Cycle:**
   1. The agent publishes a lesson (`studying`).
   2. The learner studies and asks about selections.
   3. The learner presses "I'm done" (`reviewing`).
   4. The agent gives feedback (`ready`) and updates the learning records.
   5. The learner presses "Next lesson", and the next lesson opens as "Being agreed".
   6. The new session proposes the next lesson (`propose_lesson`) and agrees it in the chat (`planning`).
   7. The agent writes it, and the draft builds up live in the centre until it is published.

## Inspirations

- **[`teach`](https://github.com/mattpocock/skills/blob/main/skills/productivity/teach/SKILL.md):** the pedagogy: mission, zone of proximal development, learning records, retrieval and spacing.
- **[T3 Code](https://github.com/pingdotgg/t3code):** provider adapters with normalized events, its own transcript store with resume by native id and history injection as fallback, app tools over HTTP MCP, and the provider and model selector.
