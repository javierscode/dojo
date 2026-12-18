---
name: open-pull-request
description: Opens the current branch's pull request, with a body written for the reviewer and before/after evidence of the change. Use when opening a pull request.
argument-hint: "Nothing, or the base branch to open it against."
---

# Open pull request

The body gives the **reviewer** what the diff cannot: why the change exists, evidence that it works, and what it can break.

Write the title and the body in the language of the repository's recent pull requests and commits. Name things the way `docs/GLOSSARY.md` names them, when it exists.

## 1. Gather

Find the base and any pull request already open for the branch:

```bash
gh pr view --json number,url,body,baseRefName
gh repo view --json defaultBranchRef
```

When a pull request is open for the branch, this run updates it, and its `baseRefName` is the base. Otherwise the base is the branch named in the arguments or the conversation, or else the default branch.

Fetch the base, then read every commit and the whole diff against it: `git log origin/<base>..HEAD` and `git diff origin/<base>...HEAD`.

You end when you know the base, whether a pull request is open, and every change in the diff.

## 2. Evidence

Evidence shows the change working with the same input on two sides: the **before** side on the base, and the **after** side on this branch. Find every claim of the change a reviewer could observe outside the tests, and give each one its evidence:

- **Visual** (UI, pages, emails, anything rendered): screenshots, and a video when the change is a flow. Read [`references/visual-evidence.md`](references/visual-evidence.md) before capturing.
- **Behaviour** (CLI, API, scripts, agent tools): the input, and each side's output in code blocks, trimmed to the fields that matter.
- **A fix**, in either kind: the failure on the before side, in the form that reveals it (the failing test, the error, the response), and its absence on the after side.

A change nobody can observe outside the tests (a refactor, configuration, CI, docs, tests alone) carries no evidence.

Open the evidence with one line naming where each side comes from: the base commit and this branch, the URL or environment, and the shared data.

Close the evidence with a **gap** line naming each check this change needs that nobody ran: a browser, a platform, a test CI does not run.

You end when every observable claim has its before and after, its after alone when the claim is new, or a gap line that says what is missing.

## 3. Body

When a pull request is open, carry over from its body anything its author added by hand that still holds, and every image the new evidence does not replace.

Open with a paragraph and no heading. It says what changes and why in one to three sentences, so a reviewer who reads only that paragraph knows whether the pull request concerns them. End it with the linked issues: each issue named in the conversation, a commit or the branch name, and each tracker issue that already names this branch. Write `Fixes #N` for an issue this pull request resolves and `Refs #N` for any other.

Then add each section of the menu whose condition holds, in this order, as `##` headings named in the body's language:

- **Summary**, when the change alters a **shape**: a control flow, a structure, the dependencies between modules. Read [`references/visual-summary.md`](references/visual-summary.md) before drawing it.
- **Evidence**, when step 2 produced evidence or a gap line.
- **Decisions**, when a choice had a real alternative: what you chose, the alternative you rejected, and why.
- **Risk**, when the door is one-way or the blast radius is wide. Write two labelled lines, each followed by a sentence on its consequence:
  - **Door**: two-way when reverting the pull request undoes it, one-way when it leaves behind what a revert cannot take back. A migration, rewritten or deleted data, a sent message or event, and a contract consumers already use are one-way.
  - **Blast radius**: what else can break. Wide: permissions and authentication, network exposure, schemas and stored data, public APIs and anything a consumer parses, feature-flag defaults, foundational shared components. Narrow, even when users see it: a small UI change, copy, a new endpoint or component nothing depends on yet, tests.

  When a contract changes, such as an API, a schema, a payload, configuration or a CLI, show the changed part of the contract before and after, and what its consumers must change.

You end when the body opens with what and why, holds every menu section whose condition holds, and holds none whose condition fails.

## 4. Title

Call the Skill tool with "conventional-commits". It settles how the title reads. The title describes the whole diff, as the summary line of one commit holding all of it.

## 5. Publish

Write the body to a temporary file outside the repository. Reference each capture in it by the same absolute path you pass to `--attach`. `gh` uploads each capture and rewrites its path to the capture's URL. Then push and create the pull request, ready for review:

```bash
git push -u origin HEAD
gh pr create --base <base> --title "<title>" --body-file <file> --attach <capture>
```

Repeat `--attach` once per capture. For a pull request already open, run `gh pr edit <number> --title "<title>" --body-file <file> --attach <capture>` instead, and leave its draft or ready state as it is.

You end when the pull request is open against the base, its published body (`gh pr view --json body`) holds no local path and every capture sits where the body placed it, and you have reported its URL.
