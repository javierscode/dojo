---
name: write-plan
description: Turns a brief into a plan of vertical-slice tasks, one file per task, written once you approve the breakdown.
argument-hint: "Nothing, or the path to a file holding the brief."
disable-model-invocation: true
---

# Write plan

Break the scope into tasks, each a **vertical slice**, and write one file per task. You write the plan and nothing else.

Read the brief first, and explore only what it leaves open. When the project has a **domain model**, read it too. Name things the way `docs/GLOSSARY.md` names them, and follow the decisions in `docs/adr/`.

## 1. Close the gaps

Reread the brief, group what it leaves unresolved by subsystem, and dispatch one read-only subagent per subsystem, in parallel. Consolidate what they report.

You end with the dependencies mapped, the **prefactors** identified, the scope's constraints written down at their exact values. A prefactor is a change that makes the change easy. When the brief already names one, validate it against the code instead of rediscovering it.

## 2. Cut

Each task is a **vertical slice**: it runs through every layer, end to end, and once finished is **verifiable** on its own.

Size each task by the behaviour it delivers, and keep it in S–M:

| Size | Behaviour delivered                                |
| ---- | -------------------------------------------------- |
| XS   | A rule or a setting; nothing observable on its own |
| S    | One behaviour, end to end                          |
| M    | A few behaviours along one path                    |
| L    | Several independent paths                          |

Merge an XS task into the task that needs it, and split an L task. Three tests force a split whatever the table says: the title needs an "and", the task touches two independent subsystems, or it delivers more than three behaviours.

You end when every piece of the scope is covered by exactly one task, and none is below S or above M.

## 3. Order

Number the tasks so each one follows everything it depends on, and give each the list of tasks that block it. Prefactors go first and high risk goes early.

You end when the order respects every dependency and no task leaves the system broken once it is done.

## 4. Approval

Present the breakdown: one line per task with its title, its size, what it delivers and what blocks it. Under each line, list the task's acceptance criteria, each with its example of input and expected result, and the interface they are tested through. The implementer turns these into tests before writing any code, and holds the code to them. Ask whether the cuts, the order and the criteria are right, and iterate.

You write files only once the user approves the breakdown.

## 5. Write

Write into `.plans/<YYYY-MM-DD-slug>/`, taking the slug from the brief's file name, or from the feature's name. Write `plan.md` from [`references/plan.template.md`](references/plan.template.md), and one `task-N.md` per task from [`references/task.template.md`](references/task.template.md).

Every section you keep states the real thing: the actual command, the actual path, the actual name. A section you cannot state that way has failed its condition, so cut it instead.
