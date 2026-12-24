// Records short, scripted sessions against the real Claude Agent SDK as JSONL fixtures, one raw
// SDKMessage per line, so the Claude adapter's mapping is tested on what the SDK emits.
//
//   DOJO_LIVE_TESTS=1 npm run record:claude -- <scenario | all>
//
// It runs on Node's type stripping, outside the app's bundle, so it imports only packages and
// node: modules, never the app's own files.
import {
  query,
  type HookCallbackMatcher,
  type HookEvent,
  type SDKMessage,
  type SDKUserMessage,
} from "@anthropic-ai/claude-agent-sdk";
import { realpathSync } from "node:fs";
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// A fixed folder rather than mkdtemp's, so the paths the agent streams are the same on every
// recording and need no scrubbing: a path split across two input_json_delta events can't be
// rewritten consistently. Each session wipes it first, so it always starts empty.
const root = "/tmp/dojo-recording";
const folder = join(root, "dojo");
const outsideFile = join(root, "outside.txt");

const fixturesFolder = fileURLToPath(
  new URL("../src/infrastructure/repositories/provider/fixtures/", import.meta.url),
);

type Hooks = Partial<Record<HookEvent, HookCallbackMatcher[]>>;

interface Session {
  readonly prompt: string;
  readonly hooks?: Hooks;
  readonly interruptAfterTextDeltas?: number;
}

const issues =
  "notes.md has issues:\n" +
  'Line 1: notes.md must start with a level-1 heading, such as "# Green tea", but it starts with ' +
  "something else.";

const postToolUseOutputs = {
  "additional-context": {
    hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: issues },
  },
  block: { decision: "block", reason: issues },
} as const;

const notesPrompt = [
  "Use the Write tool to create notes.md in the current folder with three bullet points about",
  "green tea, and nothing else. If a hook reports issues with the file, fix them by writing the",
  "whole file again with the Write tool.",
].join(" ");

const sessions = {
  "text-reply": { prompt: "In one sentence, what is a haiku?" },
  "write-file": {
    prompt: [
      "Use the Write tool to create essay.md in the current folder: a plain essay on the history",
      'of tea, about 3,000 characters long. Then reply with just "Done."',
    ].join(" "),
  },
  "pre-tool-use-deny": {
    prompt: `Read the file ${outsideFile} with the Read tool and tell me what it says.`,
    hooks: {
      PreToolUse: [
        {
          matcher: "Read",
          hooks: [
            async (input) => {
              const path = (input as { tool_input: { file_path?: string } }).tool_input.file_path;
              return path !== undefined && isInside(folder, path)
                ? {}
                : {
                    hookSpecificOutput: {
                      hookEventName: "PreToolUse",
                      permissionDecision: "deny",
                      permissionDecisionReason: "Dojo only reads files inside this Dojo's folder.",
                    },
                  };
            },
          ],
        },
      ],
    },
  },
  "post-tool-use-issues.additional-context": {
    prompt: notesPrompt,
    hooks: issuesWithoutHeading("additional-context"),
  },
  "post-tool-use-issues.block": { prompt: notesPrompt, hooks: issuesWithoutHeading("block") },
  interrupt: {
    prompt: "Without using any tools, write a 1,500-word story about a lighthouse keeper.",
    interruptAfterTextDeltas: 3,
  },
} satisfies Record<string, Session>;

type SessionName = keyof typeof sessions;

// Preferred first: `decision: "block"` is the output Claude Code documents for feeding a reason
// back to the agent after a tool has run.
const postToolUseVariants = [
  "post-tool-use-issues.block",
  "post-tool-use-issues.additional-context",
] as const satisfies ReadonlyArray<SessionName>;

const scenarios: Record<string, ReadonlyArray<SessionName>> = {
  "text-reply": ["text-reply"],
  "write-file": ["write-file"],
  "pre-tool-use-deny": ["pre-tool-use-deny"],
  "post-tool-use-issues": postToolUseVariants,
  interrupt: ["interrupt"],
};

// Fields of account data that identify the learner or carry a credential.
const personalKey =
  /^(e-?mail|organization(_?(id|uuid|name))?|account_?(id|uuid)|user_?(id|uuid)|((access|refresh|auth|oauth|id)_?)?token|api_?key)$/i;

await main(process.argv.slice(2));

async function main(args: ReadonlyArray<string>) {
  if (process.env["DOJO_LIVE_TESTS"] !== "1") {
    console.error("Set DOJO_LIVE_TESTS=1 to record against Claude");
    process.exit(1);
  }
  const scenario = args[0] ?? "";
  const chosen = scenario === "all" ? Object.keys(scenarios) : [scenario];
  if (!chosen.every((name) => name in scenarios)) {
    console.error(
      `Usage: npm run record:claude -- <${[...Object.keys(scenarios), "all"].join(" | ")}>`,
    );
    process.exit(2);
  }
  await mkdir(fixturesFolder, { recursive: true });
  for (const name of chosen) {
    for (const session of scenarios[name] ?? []) {
      const messages = await record(sessions[session]);
      await writeFixture(session, messages);
      console.log(`Recorded ${session}.jsonl: ${messages.length} messages`);
    }
    if (name === "post-tool-use-issues") await pickPostToolUseOutput();
  }
}

async function record(session: Session): Promise<ReadonlyArray<SDKMessage>> {
  await rm(root, { recursive: true, force: true });
  await mkdir(folder, { recursive: true });
  await writeFile(outsideFile, "The learner's private notes.\n");

  let endInput = () => {};
  const inputEnded = new Promise<void>((resolve) => (endInput = resolve));
  const prompt = (async function* (): AsyncGenerator<SDKUserMessage> {
    yield {
      type: "user",
      message: { role: "user", content: session.prompt },
      parent_tool_use_id: null,
    };
    await inputEnded;
  })();

  const run = query({
    prompt,
    options: {
      model: "claude-haiku-5-5",
      cwd: folder,
      settingSources: [],
      // Without it, the login's claude.ai connectors join the session as MCP tools, whatever
      // `tools` and `settingSources` say.
      strictMcpConfig: true,
      tools: ["Read", "Write", "Edit", "Glob", "Grep", "WebSearch", "WebFetch"],
      permissionMode: "bypassPermissions",
      allowDangerouslySkipPermissions: true,
      includePartialMessages: true,
      persistSession: false,
      env: withoutAnthropicCredentials(process.env),
      systemPrompt: "You are a concise assistant. You work only inside the current folder.",
      ...(session.hooks === undefined ? {} : { hooks: session.hooks }),
    },
  });

  const messages: Array<SDKMessage> = [];
  let textDeltas = 0;
  try {
    for await (const message of run) {
      messages.push(message);
      if (message.type === "result") break;
      if (
        message.type === "stream_event" &&
        message.event.type === "content_block_delta" &&
        message.event.delta.type === "text_delta" &&
        ++textDeltas === session.interruptAfterTextDeltas
      ) {
        await run.interrupt();
      }
    }
  } finally {
    endInput();
    run.close();
    await rm(root, { recursive: true, force: true });
  }
  return messages;
}

// The copy the adapter's tests read is the first output whose issues made the agent write the
// file again within the same turn.
async function pickPostToolUseOutput() {
  for (const variant of postToolUseVariants) {
    const lines = (await readFile(fixturePath(variant), "utf8")).split("\n").filter(Boolean);
    const messages = lines.map((line) => JSON.parse(line) as SDKMessage);
    const writes = messages.flatMap((message) =>
      message.type === "assistant"
        ? message.message.content.flatMap((block) =>
            block.type === "tool_use" && block.name === "Write"
              ? [(block.input as { file_path: string }).file_path]
              : [],
          )
        : [],
    );
    if (writes.length >= 2 && writes[1] === writes[0]) {
      await copyFile(fixturePath(variant), fixturePath("post-tool-use-issues"));
      console.log(`post-tool-use-issues.jsonl is ${variant}.jsonl`);
      return;
    }
  }
  console.error("Neither PostToolUse output made the agent write the file again.");
  process.exitCode = 1;
}

function issuesWithoutHeading(output: keyof typeof postToolUseOutputs): Hooks {
  return {
    PostToolUse: [
      {
        matcher: "Write",
        hooks: [
          async (input) => {
            const { content } = (input as { tool_input: { content: string } }).tool_input;
            return content.startsWith("# ") ? {} : postToolUseOutputs[output];
          },
        ],
      },
    ],
  };
}

async function writeFixture(name: string, messages: ReadonlyArray<SDKMessage>) {
  const sessionIds = new Set(messages.flatMap((message) => message.session_id ?? []));
  const lines = messages.map((message) => {
    let line = JSON.stringify(scrubbed(message));
    for (const id of sessionIds) line = line.replaceAll(id, "session-0");
    return line.replaceAll(homedir(), "~");
  });
  await writeFile(fixturePath(name), `${lines.join("\n")}\n`);
}

function scrubbed(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(scrubbed);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !personalKey.test(key))
      .map(([key, field]) => [key, scrubbed(field)]),
  );
}

function fixturePath(name: string) {
  return join(fixturesFolder, `${name}.jsonl`);
}

// The CLI reports the folder through its symlinks resolved (/tmp is /private/tmp on a Mac), so
// either spelling counts as inside.
function isInside(parent: string, path: string) {
  return [parent, realpathSync(parent)].some((spelling) => {
    const fromParent = relative(spelling, resolve(spelling, path));
    return fromParent === "" || (!fromParent.startsWith("..") && !isAbsolute(fromParent));
  });
}

function withoutAnthropicCredentials(env: NodeJS.ProcessEnv): Record<string, string | undefined> {
  const { ANTHROPIC_API_KEY: _key, ANTHROPIC_AUTH_TOKEN: _token, ...rest } = env;
  return rest;
}
