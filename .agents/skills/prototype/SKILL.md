---
name: prototype
description: Throwaway prototype that answers one design question, about logic or UI, by letting the user try it. Use when the user asks for a prototype or for options to look at, or when talking cannot settle a design question. When the idea is yours, first propose it with the question it would answer, and invoke this only after the user says yes. A design already decided is not this skill.
---

# Prototype

A prototype is **throwaway** code that answers one design question. You build it, the user tries it, and the user gives the **verdict**.

## 1. State the question

Write the question in one sentence. When the request holds several questions, take the one the others depend on and name the ones you leave.

There are two kinds of prototype, one per kind of question. Read the matching file before you build anything:

- **"Does this behave the way I expect?"** The question is about states, transitions, business rules or the shape of the data. Read [`references/logic.md`](references/logic.md).
- **"What should this look like?"** The question is about a page, a component or an interaction. Read [`references/ui.md`](references/ui.md).

Ask the user when it could be either. Nothing from the wrong kind can be reused.

## 2. Open the worktree

Create a worktree on the branch `prototype/<slug>`, off the commit you are on, with a slug that names the question. Leave the user's working copy as it is. When the question depends on their uncommitted changes, copy those changes into the worktree.

A UI prototype runs the project, so make the worktree runnable. Copy the git-ignored local files the repo needs, and install with the command its lockfile names. A logic prototype needs neither.

When the branch already exists for this same question, reuse it and its worktree.

## 3. Build

Follow the file you read. Three rules hold for both kinds:

- **Show the question on screen.** Whoever opens the prototype then knows what they are judging.
- **Keep the finish minimal.** Write only what makes the prototype run, with no tests, no abstractions and no polish. `tdd` and house rules such as `ts-handbook` apply to production code, and this is not production code. The exception is the behaviour the question asks about. When the question is about a drag gesture, the drag gesture must work in full.
- **Write no real data.** Keep state in memory and send every write to a stub.

## 4. Try it, then hand it over

Run the prototype and go through every variant, every scenario and every button yourself. Use a browser when you have one. Fix what breaks.

You end when every control responds and the console shows no errors. Then give the user the URL or the file's full path, leave the prototype running, and stop. The user gives the verdict.

## 5. Iterate

Change the prototype until the user decides. They may ask for another scenario, another round of variants, or a mix of two variants. A different question needs a different prototype.

## 6. Record the verdict

The verdict holds the question, the user's answer, the reason for it and the branch. "None of these" is a valid answer.

Commit the whole prototype on its branch, with the verdict in the commit's body. Call the Skill tool with "conventional-commits". It settles how the message reads. Then stop the server and remove the worktree. Keep the branch local and unmerged, so the prototype can be run again.

Give the user the verdict. Then go back to the work that raised the question and treat the question as answered. When production code is built from a verdict, write it from scratch under the project's rules and read the branch as reference.
