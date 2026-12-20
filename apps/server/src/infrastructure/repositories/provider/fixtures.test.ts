import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "@effect/vitest";

// The fixtures are recorded from real sessions with `npm run record:claude`; these tests only read
// them, so they never call Claude.
const fixturesFolder = fileURLToPath(new URL("./fixtures/", import.meta.url));
const repositoryRoot = fileURLToPath(new URL("../../../../../../", import.meta.url));

const scenarios = [
  "text-reply",
  "write-file",
  "pre-tool-use-deny",
  "post-tool-use-issues",
  "interrupt",
] as const;

describe("the recorded Claude fixtures", () => {
  describe.each(scenarios)("given %s.jsonl", (scenario) => {
    it("should hold one SDK message per line and end with the result", () => {
      // Given
      const path = `${fixturesFolder}${scenario}.jsonl`;

      // When
      const messages = existsSync(path) ? readMessages(scenario) : [];

      // Then
      expect(messages.length).toBeGreaterThan(0);
      expect(messages.every((message) => typeof message["type"] === "string")).toBe(true);
      expect(messages.at(-1)?.["type"]).toEqual("result");
    });

    it("should leave no secrets or personal data", () => {
      // Given
      const path = `${fixturesFolder}${scenario}.jsonl`;

      // When
      const text = existsSync(path) ? readFileSync(path, "utf8") : "missing";

      // Then
      expect(text).not.toEqual("missing");
      expect(text).not.toMatch(/sk-ant-|Bearer /);
      expect(text).not.toMatch(/[\w.+-]+@[\w-]+\.[a-z]{2,}/i);
      expect(text).not.toContain(homedir());
    });
  });

  describe("given write-file.jsonl", () => {
    it("should stream one Write call's input in at least 2 pieces", () => {
      // Given
      const messages = readMessagesIfRecorded("write-file");

      // When
      const pieces = inputDeltasPerWrite(messages);

      // Then
      expect(Math.max(0, ...pieces)).toBeGreaterThanOrEqual(2);
    });
  });

  describe("given post-tool-use-issues.jsonl", () => {
    it("should write the same path again before the first result", () => {
      // Given
      const messages = readMessagesIfRecorded("post-tool-use-issues");
      const firstResult = messages.findIndex((message) => message["type"] === "result");

      // When
      const paths = writtenPaths(messages.slice(0, firstResult));

      // Then
      expect(paths.length).toBeGreaterThanOrEqual(2);
      expect(paths.filter((path) => path === paths[0]).length).toBeGreaterThanOrEqual(2);
    });
  });
});

describe("npm run record:claude", () => {
  describe("given no DOJO_LIVE_TESTS=1", () => {
    it("should exit 1 and ask for consent", () => {
      // Given
      const { DOJO_LIVE_TESTS: _consent, ...env } = process.env;

      // When
      const run = spawnSync("npm", ["run", "record:claude", "--", "text-reply"], {
        cwd: repositoryRoot,
        env,
        encoding: "utf8",
      });

      // Then
      expect(run.status).toEqual(1);
      expect(run.stderr).toContain("Set DOJO_LIVE_TESTS=1 to record against Claude");
    });
  });
});

type Message = Record<string, unknown>;

function readMessages(scenario: string): ReadonlyArray<Message> {
  return readFileSync(`${fixturesFolder}${scenario}.jsonl`, "utf8")
    .split("\n")
    .filter((line) => line.length > 0)
    .map((line) => JSON.parse(line) as Message);
}

function readMessagesIfRecorded(scenario: string): ReadonlyArray<Message> {
  return existsSync(`${fixturesFolder}${scenario}.jsonl`) ? readMessages(scenario) : [];
}

// Counts the input_json_delta events of each Write block streamed by the main agent.
function inputDeltasPerWrite(messages: ReadonlyArray<Message>): ReadonlyArray<number> {
  const counts: Array<number> = [];
  let writeBlocks = new Map<number, number>();
  for (const message of messages) {
    if (message["type"] !== "stream_event" || message["parent_tool_use_id"] !== null) continue;
    const event = message["event"] as {
      type: string;
      index?: number;
      content_block?: { type: string; name?: string };
      delta?: { type: string };
    };
    if (event.type === "message_start") writeBlocks = new Map();
    if (
      event.type === "content_block_start" &&
      event.content_block?.type === "tool_use" &&
      event.content_block.name === "Write" &&
      event.index !== undefined
    ) {
      writeBlocks.set(event.index, counts.push(0) - 1);
    }
    if (event.type === "content_block_delta" && event.delta?.type === "input_json_delta") {
      const slot = writeBlocks.get(event.index ?? -1);
      if (slot !== undefined) counts[slot] = (counts[slot] ?? 0) + 1;
    }
  }
  return counts;
}

function writtenPaths(messages: ReadonlyArray<Message>): ReadonlyArray<string> {
  return messages.flatMap((message) => {
    if (message["type"] !== "assistant") return [];
    const content = (message["message"] as { content: ReadonlyArray<Record<string, unknown>> })
      .content;
    return content
      .filter((block) => block["type"] === "tool_use" && block["name"] === "Write")
      .map((block) => (block["input"] as { file_path: string }).file_path);
  });
}
