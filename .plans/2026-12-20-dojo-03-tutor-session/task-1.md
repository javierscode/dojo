# Record Claude sessions as fixtures

A script runs short, scripted sessions against the real Claude Agent SDK and records every SDK message to a JSONL fixture, so the Claude adapter's mapping is tested on what the SDK actually emits. The scenarios answer the open questions in `docs/DESIGN.md` § To verify first:
- which `PostToolUse` output returns issues to the agent within the same turn;
- how finely a `Write` call's input streams under `includePartialMessages`;
- whether the Claude Code login works with `settingSources: []`.

The answers replace that section.

## Acceptance criteria

Tested through `npm run record:claude -- <scenario>` and the fixtures it writes.

- [ ] Recording needs explicit consent. Example: `npm run record:claude -- text-reply` without `DOJO_LIVE_TESTS=1` exits 1 and prints "Set DOJO_LIVE_TESTS=1 to record against Claude".
- [ ] Each scenario writes one fixture of raw SDK messages. Example: `DOJO_LIVE_TESTS=1 npm run record:claude -- text-reply` writes `apps/server/src/infrastructure/repositories/provider/fixtures/text-reply.jsonl`. Each line parses as JSON with a `type` field, and the last line has `type: "result"`.
- [ ] The scenarios cover what the adapter maps:
  - `text-reply`: a plain answer.
  - `write-file`: the agent writes a file of about 3,000 characters in the session's folder.
  - `pre-tool-use-deny`: the agent tries to `Read` a file outside the folder, and the hook denies it.
  - `post-tool-use-issues`: after a `Write`, the `PostToolUse` hook returns issues.
  - `interrupt`: the script interrupts mid-turn.

  Example: after recording all five, the folder holds those five `.jsonl` files.
- [ ] A `Write` streams in pieces. Example: in `write-file.jsonl`, one `tool_use` block named `Write` has at least 2 `stream_event` lines with `delta.type === "input_json_delta"`.
- [ ] The `PostToolUse` issues reach the agent within the same turn. Example: in `post-tool-use-issues.jsonl`, a second `Write` to the same path comes before the first `result` line.
- [ ] Recording leaves no secrets in the fixtures. Example: `grep -E "sk-ant-|Bearer " apps/server/src/infrastructure/repositories/provider/fixtures/*.jsonl` finds nothing.
- [ ] DESIGN records what the spike found. Example: `docs/DESIGN.md` no longer has "## To verify first". It has "## What the spike found", with three bullets:
  - the `PostToolUse` output the adapter will use, `additionalContext` or `decision: "block"` with `reason`;
  - the median number of characters per `input_json_delta` in `write-file`;
  - whether the Claude Code login worked with `settingSources: []`.

## Verification

- `npm run record:claude -- text-reply; test $? -eq 1` covers the consent criterion
- `DOJO_LIVE_TESTS=1 npm run record:claude -- all` covers the recording criteria, on a Mac signed in to Claude Code
- `npm test -- fixtures` runs a small test that checks the five fixtures exist and parse, and that `write-file` and `post-tool-use-issues` have the shape above, without calling Claude
- `! grep -E "sk-ant-|Bearer " apps/server/src/infrastructure/repositories/provider/fixtures/*.jsonl` covers the secrets criterion
- Reviewer judgement: the "What the spike found" section states what the fixtures show

## Constraints

- The script runs sessions in a fresh temporary folder, with the `query()` options in the plan's Constraints (`settingSources: []`, the tool list, `bypassPermissions`, `includePartialMessages`), on `claude-haiku-5-5`.
- For `post-tool-use-issues`, the script tries both hook outputs, `{ hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext } }` and `{ decision: "block", reason }`, records one fixture each (`post-tool-use-issues.additional-context.jsonl` and `post-tool-use-issues.block.jsonl`), and the copy named `post-tool-use-issues.jsonl` is the output that worked.
- Before a fixture is written, the script replaces session ids with `"session-0"`, and removes email, organization and token fields from `system/init` and account data.
- The script lives in `apps/server/scripts/`, outside `src/`, and is never bundled.

## Interfaces

- Produces the fixtures in `apps/server/src/infrastructure/repositories/provider/fixtures/`: `text-reply.jsonl`, `write-file.jsonl`, `pre-tool-use-deny.jsonl`, `post-tool-use-issues.jsonl`, `interrupt.jsonl`, each one raw `SDKMessage` per line, for `task-2` and plan 06.
- Produces the "What the spike found" section in `docs/DESIGN.md`, which names the `PostToolUse` output, for plan 05's `task-1`.

## Reading context

- `docs/DESIGN.md:281-287` shows the three open questions.
- `docs/DESIGN.md:148-157` shows the options the Claude adapter will run with.
- `node_modules/@anthropic-ai/claude-agent-sdk/sdk.d.ts` declares `Options`, `Query`, `SDKMessage`, `SDKPartialAssistantMessage` (`type: "stream_event"`), `PreToolUseHookSpecificOutput` and `PostToolUseHookSpecificOutput`. Search it by those names.

## Files affected

- `apps/server/scripts/record-claude-session.ts`
- `apps/server/src/infrastructure/repositories/provider/fixtures/*.jsonl`
- `apps/server/src/infrastructure/repositories/provider/fixtures.test.ts`
- `package.json`
- `docs/DESIGN.md`

## Blocked by

none
