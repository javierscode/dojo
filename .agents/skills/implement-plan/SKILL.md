---
name: implement-plan
description: Runs a plan's tasks as parallel subagents, each reviewed before it merges, into a single pull request.
argument-hint: "The path to the folder of the plan to implement."
disable-model-invocation: true
---

# Implement plan

You orchestrate; the subagents write the code. You read `plan.md` and the ledger, and nothing else. Every `task-N.md` belongs to the subagent working it, and keeping them out of your context is what makes the whole run fit in one.

The run carries one name over from the plan: `<slug>`, the name of the plan's folder with its date prefix stripped. It names the integration branch `<type>/<agent>/<slug>` — the Conventional Commits type the plan lands as, then the agent running it — and every task branch and worktree hangs off it.

The **ledger** is `<path>/progress.md`. It holds the run's base, each task's state (`pending`, `implementing`, `in review`, `merged`, `pruned`), the **Open questions** of every merged task, and for each pruned task what the reviewer last asked of it and the worktree it waits in. Write each change the moment it happens.

## 1. Open the run

Read `<path>/plan.md`. Its `Tasks` table gives you each task's number, title and `Blocked by`: that table is your map for the run.

Create the integration branch from the branch you are on and switch to it. The branch you were on is the run's **base**: start the ledger with it and every task `pending`.

When that branch already exists, this is a resume. Switch to it and read the ledger. Every task whose commit the branch carries is done, and you work the rest, whatever state the ledger gives them.

## 2. Work the frontier

The **frontier** is every unfinished task whose `Blocked by` tasks have all merged. Start every task on it at once, each subagent in the background, and re-form it each time a task merges, starting whatever joins it.

The frontier runs as a **pipeline**: the moment a subagent returns, take that task's next step, so its review, its merge and every task its merge unblocks wait on that task alone.

Each task runs its own loop, up to **three rounds**:

1. **Worktree.** Give the task a worktree on the branch `<slug>-task-N`, off the integration branch. When that branch already exists, reuse it and its worktree. Then make it runnable: copy the git-ignored local files the repo needs, and install with the command its lockfile names.
2. **Implement.** Dispatch a subagent with [`references/implementer.md`](references/implementer.md), the path to `task-N.md`, its worktree, the round number, the corrections from the last round, and the **Deviations** and **Open questions** its direct blockers reported. It returns four blocks.
3. **Review.** Dispatch a subagent with [`references/reviewer.md`](references/reviewer.md), the path to `task-N.md` and the worktree. It returns `approved`, or `corrections` with a list.

`corrections` opens another round at step 2, in the same worktree.

`approved` merges, and you merge one task at a time: `git merge --squash <slug>-task-N`, committed with a summary written from the task's title and a body holding the implementer's **Design decisions**, **Deviations** and **Trade-offs**, empty blocks left out. Call the Skill tool with "conventional-commits". It settles how the summary reads. A conflict here means the branch moved underneath it, so send the task back to step 2. Then remove the worktree and the branch.

Three rounds without an approval **prunes** the task: leave its worktree and branch on disk as the evidence, drop everything that depends on it, and keep working the rest of the frontier.

## 3. Audit the seams

Once the frontier empties, dispatch one subagent with [`references/auditor.md`](references/auditor.md), the plan's path and the integration branch against the run's base. It returns a list of fixes; dispatch one subagent to apply all of them on the integration branch and commit. One pass, and no review behind it.

## 4. Close

A pruned run ends here: report the ledger in the chat, with the command that opens the pull request once the human has dealt with it, `/open-pull-request <base>`.

When every task landed, present the ledger's Open questions to the human, grouped by task, and wait for their answers. Dispatch one subagent with the answers that change code, to apply them on the integration branch and commit with each decision in the commit's body.

Then call the Skill tool with "open-pull-request", naming the run's base.
