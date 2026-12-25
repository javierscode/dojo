<div align="center">

<img src="assets/icon.svg" width="88" height="88" alt="">

# Dojo

**Learn anything with a tutor that writes the next lesson for you.**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshot-dark.png">
  <img src="assets/screenshot-light.png" alt="A Dojo called Learn Effect-TS, open on lesson 3, Errors in the types. The lesson shows a warm-up quiz answered correctly and a TypeScript example. Beside it, the tutor answers a question about a quoted passage.">
</picture>

</div>

Tell Dojo what you want to learn. Claude finds out why, picks good sources and teaches you in short interactive lessons, each one built on what you got right and wrong in the last.

## Stop scrolling through chat answers. Start learning.

An AI chat explains anything, but you mostly read and nod along. Dojo makes you **practise**: you recall, write and get corrected, in an app made for studying.

- 🎯 **It starts with your why.** The tutor interviews you first. Every lesson then serves your goal, not a generic syllabus.
- ✍️ **You answer inside the lesson.** Quizzes correct themselves the moment you pick. You write code and text right there, and your tutor reviews it. Nothing to copy or paste.
- 💬 **Stuck on a sentence? Ask about it.** Select it, press <kbd>⌘L</kbd>, and your tutor answers knowing exactly what you are reading.
- 🧠 **It keeps track of what you know.** Your tutor records what you have understood and what you had wrong, and opens each new lesson with a warm-up on earlier ones.
- 🎛️ **Lessons can be hands-on.** Highlighted code, math, diagrams, and interactive exercises built for the idea you are learning.
- 📚 **Learn several things at once.** Rust, sourdough, music theory: each topic gets its own Dojo, with its own mission, lessons and tutor.

## How it works

1. **Say what you want to learn.** A short conversation turns it into your mission.
2. **Agree on a lesson.** Your tutor proposes one, and you can steer it before it is written.
3. **Study.** Watch the lesson appear block by block, then read, answer and ask.
4. **Press "I'm done".** You get feedback on each answer, and the next lesson builds on it.

## Standing on the shoulders of

- **[`teach`](https://github.com/mattpocock/skills/blob/main/skills/productivity/teach/SKILL.md), by Matt Pocock.** The teaching method comes from this skill: missions, learning records, and recalling instead of rereading. Dojo gives it an app of its own.
- **[T3 Code](https://github.com/pingdotgg/t3code), by Theo.** It showed how good a desktop app around a coding agent can be, and it inspired how Dojo talks to Claude under the hood.

> [!NOTE]
> Dojo is a personal project at v0.1. It runs on macOS, with Claude as its only provider for now.

## Getting started

You need:

- macOS
- Node.js 22.12 or later in the 22 line, 24, or 26 and later
- [Claude Code](https://code.claude.com/docs/en/setup), kept up to date. Your tutor runs on it, and Dojo doesn't include it
- A Claude Code login, or an Anthropic API key

```sh
npm install
npm run dev
```

On first launch, Dojo asks whether to use the login or the key. You can switch later in Settings (<kbd>⌘,</kbd>).

To install it as a regular app, build it and move the result to `/Applications`:

```sh
npm run package   # creates Dojo.app under dist/
```

The build is signed ad hoc and not notarized, so it is meant for the Mac that built it.

## Your data

Everything the app saves about a Dojo lives in one folder on your Mac: the tutor's Markdown files, your answers and the chat transcripts. There is no database and no sync. The Claude CLI also keeps its own session history, outside that folder.

| App           | Folder                                          |
| ------------- | ----------------------------------------------- |
| Installed     | `~/Library/Application Support/Dojo/dojos/`     |
| `npm run dev` | `~/Library/Application Support/Dojo Dev/dojos/` |

The tutor runs through the Claude Agent SDK, so your messages and answers are sent to Anthropic. It can search and fetch web pages, but its file access is limited to its own Dojo folder and it has no shell. An API key is stored encrypted, and Dojo never reads your Claude Code login's tokens.

## Development

Dojo is an npm workspace in TypeScript, with Effect on the backend and React, Tailwind and shadcn/ui on the frontend.

| Path                  | What it holds                                                                       |
| --------------------- | ----------------------------------------------------------------------------------- |
| `apps/server`         | Electron's main process: sessions, lesson validation, storage and the tutor's tools |
| `apps/client`         | The renderer: the React interface                                                   |
| `packages/api-schema` | The types both apps share                                                           |
| `packages/ui`         | The shadcn/ui components and theme                                                  |
| `smoke`               | End-to-end tests with Playwright                                                    |

| Command                  | What it does                                                               |
| ------------------------ | -------------------------------------------------------------------------- |
| `npm run dev`            | Runs the app and reloads it on changes                                     |
| `npm test`               | Runs the unit and page tests                                               |
| `npm run typecheck`      | Checks types                                                               |
| `npm run lint`           | Runs oxlint                                                                |
| `npm run format:check`   | Checks formatting with oxfmt                                               |
| `npm run smoke`          | Builds the app and runs the end-to-end tests                               |
| `npm run package`        | Builds `Dojo.app`                                                          |
| `npm run smoke:packaged` | Runs the end-to-end tests on the packaged app; run `npm run package` first |

These environment variables change how the app starts:

| Variable                  | Effect                                                                                         |
| ------------------------- | ---------------------------------------------------------------------------------------------- |
| `DOJO_HIDDEN=1`           | Runs without showing the window                                                                |
| `DOJO_FAKE_PROVIDER=1`    | Replaces Claude with a scripted tutor, which needs no Claude Code; ignored in the packaged app |
| `DOJO_USER_DATA=<folder>` | Keeps the app's data in another folder                                                         |

## License

Dojo's code is published under the [MIT License](LICENSE). The app also includes the Claude Agent SDK, which is Anthropic's proprietary software and is subject to [its own terms](https://code.claude.com/docs/en/legal-and-compliance).

The packaged app lists all the third-party code it contains, with its licenses, in `Contents/Resources/THIRD-PARTY-NOTICES.txt`.

---

Created in [T3 Code](https://t3.codes).
