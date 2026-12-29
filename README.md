<div align="center">

<img src="assets/icon.svg" width="88" height="88" alt="">

# Dojo

**Learn anything with a tutor that writes the next lesson for you.**

**[Download for Apple Silicon Macs](https://github.com/javierscode/dojo/releases/latest)** · [What you need and how to install it](#getting-started)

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
> Dojo is a personal project, still at v0. It runs on macOS, with Claude as its only provider for now.

## Getting started

You need:

- A Mac with Apple Silicon and macOS 13 or later
- [Claude Code](https://code.claude.com/docs/en/setup), kept up to date. Your tutor runs on it, and Dojo doesn't include it
- A Claude Code login, which the free Claude plan doesn't include, or an Anthropic API key

> [!TIP]
> Claude Code's own installer keeps it up to date for you. Its stable channel and Homebrew's default cask run about a week behind, so Dojo may ask for a version they don't have yet. If that happens, Dojo shows you the command that fixes it.

### Install

1. Download the `.dmg` file from the [latest release](https://github.com/javierscode/dojo/releases/latest), under **Assets**.
2. Open it and drag Dojo to Applications.
3. Open Dojo. macOS blocks it, because Apple hasn't notarized it. Close the warning without moving Dojo to the Trash.
4. Go to **System Settings → Privacy & Security**, scroll down and click **Open Anyway**. The button is there for [about an hour](https://support.apple.com/guide/mac-help/mh40616/mac) after you try to open Dojo.
5. Confirm that you want to open it. macOS may ask for your Mac's password.

Do this only with a Dojo you downloaded from this repository. [Apple's guide](https://support.apple.com/en-us/102445) explains the steps and the risk of opening an app it hasn't checked.

On first launch, Dojo asks whether to use the login or the key. You can switch later in Settings (<kbd>⌘,</kbd>).

### Update

Dojo doesn't tell you when there is a new version, but GitHub can, if you have an account. In [this repository](https://github.com/javierscode/dojo), click **Watch → Custom**, choose **Releases** and apply.

To update, quit Dojo, download the new `.dmg` and drag Dojo to Applications again, replacing the one you had. Your Dojos stay, because they live [outside the app](#your-data). If macOS blocks the new version too, allow it the same way.

> [!IMPORTANT]
> If you use an API key, macOS asks for your Mac's password after each update, so that Dojo can use "Dojo Safe Storage", the keychain item that unlocks the key. This is expected: Dojo isn't signed with an Apple developer account, so macOS takes each version for a different app. Choose **Always Allow**, or it will ask each time Dojo needs the key. If you chose it and macOS asks again without an update, don't enter your password, and see [what Apple advises](https://support.apple.com/guide/keychain-access/kyca1331/mac).

## Your data

Everything Dojo saves stays on your Mac: the tutor's Markdown files, your answers and the chat transcripts. There is no database and no sync. Your tutor is Claude, so your messages and answers are sent to Anthropic.

[SECURITY.md](SECURITY.md) says [what your tutor can do](SECURITY.md#what-your-tutor-can-do) and [where your data and your API key are kept](SECURITY.md#where-your-data-is-kept).

## Contributing

Bug reports, ideas and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) explains how to run Dojo from its code and send a change.

## License

Dojo's code is published under the [MIT License](LICENSE). The app also includes the Claude Agent SDK, which is Anthropic's proprietary software and is subject to [its own terms](https://code.claude.com/docs/en/legal-and-compliance).

The packaged app lists all the third-party code it contains, with its licenses, in `Contents/Resources/THIRD-PARTY-NOTICES.txt`.

---

Created in [T3 Code](https://t3.codes).
