# Contributing to Dojo

Anyone can report a bug, suggest an idea or send a pull request. To report or suggest something, [open an issue](https://github.com/javierscode/dojo/issues/new/choose). If it's a security flaw, follow [SECURITY.md](SECURITY.md) instead.

The rest of this guide goes from cloning the repository to a pull request that passes its checks.

## Set up

You need:

- A Mac, to run the app and its end-to-end tests
- Node.js 22.12 or later in the 22 line, 24, or 26 and later
- Claude Code and a way to sign in, as [the README says](README.md#getting-started), only to talk to the real tutor

[Fork the repository](https://github.com/javierscode/dojo/fork), then clone your fork, with your GitHub user in place of `YOUR-USER`:

```sh
git clone https://github.com/YOUR-USER/dojo.git
cd dojo
npm install
```

## Run the app

```sh
npm run dev
```

The interface reloads as you edit it. To rebuild and restart the app when you change `apps/server` too, run `npm run dev -- --watch`.

This copy keeps its data in `~/Library/Application Support/Dojo Dev/`, apart from the Dojo you may have installed.

### Without spending your Claude quota

Dojo has a scripted tutor that needs neither Claude Code nor an account:

```sh
DOJO_FAKE_PROVIDER=1 DOJO_USER_DATA=/tmp/dojo-fake npm run dev
```

When Dojo asks how to connect, choose **Claude Code login**, which the scripted tutor always accepts. Then start a Dojo on any topic and keep answering: whatever you write, it goes through the same mission, resources and first lesson.

These variables change how the app starts:

| Variable                  | Effect                                                               |
| ------------------------- | -------------------------------------------------------------------- |
| `DOJO_FAKE_PROVIDER=1`    | Replaces Claude with the scripted tutor; ignored in the packaged app |
| `DOJO_USER_DATA=<folder>` | Keeps the app's data in another folder, given by its absolute path   |
| `DOJO_HIDDEN=1`           | Runs without showing the window                                      |

## Find your way around

Dojo is an npm workspace in TypeScript, with Effect on the backend and React, Tailwind and shadcn/ui on the frontend.

| Path                  | What it holds                                                                       |
| --------------------- | ----------------------------------------------------------------------------------- |
| `apps/server`         | Electron's main process: sessions, lesson validation, storage and the tutor's tools |
| `apps/client`         | The renderer: the React interface                                                   |
| `packages/api-schema` | The types both apps share                                                           |
| `packages/ui`         | The shadcn/ui components and theme                                                  |
| `smoke`               | End-to-end tests with Playwright                                                    |

[The glossary](docs/GLOSSARY.md) fixes what each word means here, in the code and in the app. [The decision records](docs/adr) say why Dojo is built this way, and [the TypeScript handbook](.agents/skills/ts-handbook/SKILL.md) covers layers, file names and tests.

## Check your change

Each command is also a check on your pull request. None of them uses your Claude quota.

| Command                | What it does                                                   | Check on the pull request |
| ---------------------- | -------------------------------------------------------------- | ------------------------- |
| `npm run typecheck`    | Checks types                                                   | `Typecheck`, required     |
| `npm run lint`         | Runs oxlint                                                    | `Lint`, required          |
| `npm run format:check` | Checks formatting with oxfmt; `npx oxfmt` fixes it             | `Format`, required        |
| `npm test`             | Runs the unit and page tests                                   | `Test`, required          |
| `npm run smoke`        | Builds the app and runs the end-to-end tests, without a window | `Smoke`, optional         |

If you change how Dojo is packaged, build it too:

| Command                  | What it does                                                               |
| ------------------------ | -------------------------------------------------------------------------- |
| `npm run package`        | Builds `Dojo.app` under `dist/`                                            |
| `npm run smoke:packaged` | Runs the end-to-end tests on the packaged app; run `npm run package` first |
| `npm run package:dmg`    | Builds the DMG for Apple Silicon under `dist/`, as a release does          |

## Add a changeset

Every pull request adds a note about what changes for whoever uses Dojo, and an empty one when they won't notice. [AGENTS.md](AGENTS.md#changesets) has the command for each case. Commit the file it creates in `.changeset/` with your change.

The `Changeset` check, also required, fails without that file and tells you how to add it.

## Open the pull request

Push your branch to your fork and open the pull request against `main`.

- **Until something of yours is merged here**, GitHub holds the checks of your pull requests until the maintainer approves them.
- **`Smoke` can end up cancelled** when GitHub has no Mac free to run it. That isn't your change's fault, and it doesn't block the merge.
- **Your commits reach `main` as you wrote them**, because pull requests are only merged with a merge commit. The ones there follow [these rules](.agents/skills/conventional-commits/SKILL.md), based on Conventional Commits.

## How a version comes out

The [Release workflow](.github/workflows/release.yml) gathers the notes that reach `main` in a pull request titled `chore: release Dojo X.Y.Z`. When the maintainer merges it, the workflow builds the DMG, tests the app and publishes both the DMG and the notes in [Releases](https://github.com/javierscode/dojo/releases).
