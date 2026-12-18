# <Imperative title, one action>

<One paragraph: the end-to-end behaviour this task makes work, seen from the outside.>

## Acceptance criteria

Tested through <the public interface the tests exercise: a function, an endpoint, a command>.

- [ ] <Verifiable condition, happy path>. Example: <input> gives <expected result>
- [ ] <Verifiable condition, on invalid input or a missing resource>. Example: <input> gives <expected result>

## Verification

Commands that run as they are from the repo root and pass or fail clearly, proving the criteria a command can prove. A criterion that resists automation is listed as reviewer judgement.

- `<command>` covers <which criteria>
- Reviewer judgement: <criterion>

## Constraints

Keep when the scope fixed something this task respects without changing it. Each one verifiable here appears as an acceptance criterion too.

- <constraint>

## Interfaces

Keep when this task shares names or types with another. Each implementer sees only their own file, so write the names in both files.

- Consumes <name> with <signature or shape>, from `task-N`
- Produces <name> with <signature or shape>, for `task-N`

## Reading context

Code the exploration found that the implementer would not find on their own. What this task changes goes in `Files affected`.

- <full path from the repo root>:<first line>-<last line> shows <what this task takes from it>

## Files affected

What this task creates or modifies. A forecast, not a finding.

- <full path from the repo root>

## Blocked by

<Every `task-N` that gates this one, or "none".>
