import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { ModelId } from "@dojo/api-schema";
import { Effect, Layer, Ref } from "effect";
import { ModelInfo } from "../../../../domain/entities/model-info.entity";
import { InfrastructureException } from "../../../../domain/exceptions/infrastructure.exception";
import type { McpConnection } from "../../../../domain/repositories/mcp-server.repository";
import {
  type ProviderEvent,
  ProviderRepository,
  type SessionSpec,
  type TutorMessage,
} from "../../../../domain/repositories/provider.repository";
import * as InMemoryProviderRepository from "../in-memory-provider.repository";

/**
 * The tutor `DOJO_FAKE_PROVIDER=1` plays, so the smoke tests and the views fill in without Claude.
 * Only the first session gets the greeting. The learner's first answers, after the kickoff, have
 * it write a mission, resources, a learning record and a reference, then propose lesson 1 through
 * the app's MCP server. The next answer agrees, so it writes lesson 1 as Claude streams a Write,
 * block by block, and publishes it. Finishing the lesson has it give its feedback, and a later
 * session's kickoff has it greet the learner. Every answer ends the tutor's turn.
 */
type Emit = (events: ReadonlyArray<ProviderEvent>) => Effect.Effect<void>;

export const layer = Layer.effect(
  ProviderRepository,
  Effect.gen(function* () {
    const inner = yield* ProviderRepository;
    const store = yield* InMemoryProviderRepository.InMemoryProviderStore;
    const sends = yield* Ref.make(0);
    const answer = (spec: SessionSpec, messages: ReadonlyArray<TutorMessage>, emit: Emit) =>
      Effect.gen(function* () {
        const sent = yield* Ref.updateAndGet(sends, (count) => count + 1);
        if (sent === 1) return;
        if (messages.some(({ text }) => text.startsWith(FINISH_LEAD)))
          return yield* review(spec, emit);
        if (messages.some(({ text }) => text.includes(LATER_KICKOFF_MARK)))
          return yield* emit([
            { _tag: "TextDelta", text: FAKE_NEXT_PROPOSAL },
            { _tag: "TurnEnded", reason: "completed" },
          ]);
        if (sent - 2 === FAKE_FILES.length) {
          yield* callOverMcp(spec.mcp, "propose_lesson", FAKE_PROPOSAL);
          return yield* emit([
            { _tag: "TextDelta", text: FAKE_PROPOSAL_REPLY },
            { _tag: "TurnEnded", reason: "completed" },
          ]);
        }
        if (sent - 3 === FAKE_FILES.length) return yield* writeLesson(spec, emit);
        const file = FAKE_FILES[sent - 2];
        if (file === undefined)
          return yield* emit([
            { _tag: "TextDelta", text: "Noted." },
            { _tag: "TurnEnded", reason: "completed" },
          ]);
        const path = join(spec.cwd, file.name);
        yield* writeText(path, file.text);
        yield* emit([
          { _tag: "FileWritten", path },
          { _tag: "TextDelta", text: file.reply },
          { _tag: "TurnEnded", reason: "completed" },
        ]);
      });

    // Each step waits long enough for the page to show it before the next lands.
    const writeLesson = (spec: SessionSpec, emit: Emit) =>
      Effect.gen(function* () {
        const path = join(spec.cwd, FAKE_LESSON_PATH);
        for (const content of FAKE_LESSON_STEPS) {
          yield* emit([{ _tag: "FileWriteProgress", toolUseId: "fake-write", path, content }]);
          yield* Effect.sleep(STEP);
        }
        yield* writeText(path, FAKE_LESSON);
        const publish = {
          toolUseId: "fake-publish",
          tool: "mcp__dojo__publish_lesson",
          input: { path: FAKE_LESSON_PATH },
        };
        yield* emit([
          { _tag: "FileWritten", path },
          { _tag: "ToolActivity", ...publish, status: "running" },
        ]);
        const result = yield* callOverMcp(spec.mcp, "publish_lesson", { path: FAKE_LESSON_PATH });
        yield* emit([
          {
            _tag: "ToolActivity",
            ...publish,
            status: result.isError ? "failed" : "done",
            result: result.text,
          },
          { _tag: "TextDelta", text: FAKE_LESSON_REPLY },
          { _tag: "TurnEnded", reason: "completed" },
        ] satisfies ReadonlyArray<ProviderEvent>);
      });

    // The pause lets the page show the review before the feedback lands.
    const review = (spec: SessionSpec, emit: Emit) =>
      Effect.gen(function* () {
        yield* Effect.sleep("1 second");
        const feedback = {
          toolUseId: "fake-feedback",
          tool: "mcp__dojo__give_feedback",
          input: FAKE_FEEDBACK,
        };
        yield* emit([{ _tag: "ToolActivity", ...feedback, status: "running" }]);
        const result = yield* callOverMcp(spec.mcp, "give_feedback", FAKE_FEEDBACK);
        yield* emit([
          {
            _tag: "ToolActivity",
            ...feedback,
            status: result.isError ? "failed" : "done",
            result: result.text,
          },
          { _tag: "TextDelta", text: "Noted." },
          { _tag: "TurnEnded", reason: "completed" },
        ] satisfies ReadonlyArray<ProviderEvent>);
      });

    // The answer plays on in the session's scope, as Claude works after a send returns: the
    // supervisor sends holding the Dojo's lock, which it needs again to read each event.
    return ProviderRepository.of({
      ...inner,
      open: (spec) =>
        Effect.gen(function* () {
          const session = yield* inner.open(spec);
          const scope = yield* Effect.scope;
          // Each Dojo's tutor answers in its own session, whichever opened last.
          const index = (yield* store.sessions).findIndex((opened) => opened.spec === spec);
          const emit: Emit = (events) => store.emit(events, index);
          return {
            ...session,
            send: (messages) =>
              Effect.andThen(
                session.send(messages),
                Effect.forkIn(answer(spec, messages, emit), scope),
              ),
          };
        }),
    });
  }),
).pipe(
  Layer.provide(
    Layer.effectDiscard(
      InMemoryProviderRepository.InMemoryProviderStore.use((store) =>
        Effect.all([
          store.script([
            { _tag: "TextDelta", text: "Hi! What do you want to learn this for?" },
            { _tag: "TurnEnded", reason: "completed" },
          ]),
          Ref.set(store.models, [
            new ModelInfo({
              id: ModelId.make("sonnet"),
              name: "Sonnet 5.5",
              description: "Balanced",
              efforts: ["low", "medium", "high", "xhigh", "max"],
            }),
            new ModelInfo({
              id: ModelId.make("haiku"),
              name: "Haiku 5.5",
              description: "Fastest",
              efforts: [],
            }),
          ]),
        ]),
      ),
    ).pipe(Layer.provideMerge(InMemoryProviderRepository.layer)),
  ),
);

const FAKE_MISSION = [
  "# Sourdough for weekend loaves",
  "",
  "I want to bake a decent loaf at the weekend without following the recipe blindly.",
  "",
  "## Success looks like",
  "",
  "- A loaf with an open crumb from my own starter.",
  "- Reading when the starter is ready by sight and smell.",
  "",
  "## Constraints",
  "",
  "- Ten minutes on weekdays to feed the starter.",
  "",
  "## Out of scope",
  "",
  "- Enriched doughs.",
  "",
].join("\n");

const FAKE_RESOURCES = [
  "# Resources",
  "",
  "## To learn from",
  "",
  "- [Tartine Bread](https://tartinebakery.com/) (primary): the country loaf, step by step.",
  "- [The Perfect Loaf](https://www.theperfectloaf.com/): photos of each stage, to check yours against.",
  "",
  "## People to ask",
  "",
  "- [r/Sourdough](https://www.reddit.com/r/Sourdough/): post a crumb shot and ask what went wrong.",
  "",
  "## Still missing",
  "",
  "A guide to reading a starter by smell, which no source covers well.",
  "",
].join("\n");

const FAKE_RECORD = [
  "---",
  "kind: prior",
  "---",
  "# Already feeds a starter",
  "",
  "Keeps a rye starter alive with daily feeds, so the lessons can start from shaping.",
  "",
].join("\n");

const FAKE_REFERENCE = [
  "# Reading your starter",
  "",
  "| Sign | What it means |",
  "| --- | --- |",
  "| Doubled, domed | Ready to mix |",
  "| Fallen, sour smell | Past its peak: feed it again |",
  "",
].join("\n");

const FAKE_FILES = [
  {
    name: "MISSION.md",
    text: FAKE_MISSION,
    reply: "I saved your mission. Next, I look for resources.",
  },
  { name: "RESOURCES.md", text: FAKE_RESOURCES, reply: "I found a few sources." },
  {
    name: "learning-records/0001-feeds-a-starter.md",
    text: FAKE_RECORD,
    reply: "I noted that you already feed a starter.",
  },
  {
    name: "reference/starter.md",
    text: FAKE_REFERENCE,
    reply: "I wrote a cheat sheet on reading your starter.",
  },
];

const FAKE_PROPOSAL = {
  title: "Reading your starter",
  objective: "Tell when your starter is ready to mix, by sight and smell.",
  duration: 15,
};

const FAKE_PROPOSAL_REPLY =
  "I propose a first lesson: reading your starter, in about 15 minutes. Shall I write it?";

const FAKE_LESSON_PATH = "lessons/0001-reading-your-starter.md";

const FAKE_FRONTMATTER = [
  "---",
  "title: Reading your starter",
  "objective: Tell when your starter is ready to mix, by sight and smell.",
  "duration: 15",
  "primarySource:",
  "  title: Tartine Bread",
  "  url: https://tartinebakery.com/",
  "---",
  "",
].join("\n");

const FAKE_PROSE = [
  "A starter is ready when its yeast is at its most active. Feed it, then watch it rise: its",
  "volume $V(t)$ grows until the flour runs out, and then it falls.",
  "",
  "$$",
  "\\text{hydration} = \\frac{\\text{water}}{\\text{flour}} \\times 100\\%",
  "$$",
  "",
  "```mermaid",
  "graph LR",
  "  fed[Fed] --> rising[Rising]",
  "  rising --> peak[Doubled and domed]",
  "  peak --> fallen[Fallen and sour]",
  "  fallen -->|feed again| fed",
  "```",
  "",
  "",
].join("\n");

const FAKE_QUIZ = [
  "```quiz id=w1",
  "question: Your starter doubled and its top is domed. What now?",
  "options:",
  "  - text: Mix the dough while it peaks",
  "    correct: true",
  "    explanation: The yeast is at its most active, so the dough rises best.",
  "  - text: Feed it again and wait a day",
  "  - text: Put it in the fridge to rest",
  "```",
  "",
  "",
].join("\n");

const FAKE_FREEFORM = [
  "```freeform id=f1",
  "mode: recall",
  "prompt: What smell tells you the starter has fallen past its peak?",
  "solution: A sharp, vinegary sourness.",
  "```",
  "",
].join("\n");

const FAKE_LESSON = `${FAKE_FRONTMATTER}${FAKE_PROSE}${FAKE_QUIZ}${FAKE_FREEFORM}`;

// Six cuts of the file as its Write streams: the title, then the prose, the quiz and the freeform
// block, each showing once the fence after it opens or its own closes.
const FAKE_LESSON_STEPS = [
  FAKE_FRONTMATTER.length + 60,
  FAKE_FRONTMATTER.length + FAKE_PROSE.length + 40,
  FAKE_FRONTMATTER.length + FAKE_PROSE.length + FAKE_QUIZ.length,
  FAKE_FRONTMATTER.length + FAKE_PROSE.length + FAKE_QUIZ.length + 30,
  FAKE_LESSON.length - "```\n".length,
  FAKE_LESSON.length,
].map((length) => FAKE_LESSON.slice(0, length));

const STEP = "700 millis";

const FAKE_LESSON_REPLY = "Lesson 1 is ready. Work through it, then press I'm done.";

const FINISH_LEAD = "The learner finished lesson";

const LATER_KICKOFF_MARK = "The last lesson was on";

const FAKE_FEEDBACK = {
  items: [
    { blockId: "w1", verdict: "correct", comment: "You mixed it at its peak." },
    { blockId: "f1", verdict: "partial", comment: "Sour, yes: vinegary is the word." },
  ],
};

const FAKE_NEXT_PROPOSAL = "Your records say shaping is next. Shall we start there?";

const writeText = (path: string, text: string) =>
  Effect.tryPromise({
    try: () => mkdir(dirname(path), { recursive: true }).then(() => writeFile(path, text)),
    catch: (cause) => new InfrastructureException({ cause }),
  });

// A stateless MCP server answers a lone tools/call, so the fake needs no MCP client.
const callOverMcp = (mcp: McpConnection, name: string, args: Record<string, unknown>) =>
  Effect.tryPromise({
    try: async () => {
      const response = await fetch(mcp.url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${mcp.token}`,
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name, arguments: args },
        }),
      });
      if (!response.ok) throw new Error(`${name} answered ${response.status}`);
      const { result } = (await response.json()) as {
        result: { content: ReadonlyArray<{ text: string }>; isError?: boolean };
      };
      return {
        text: result.content.map((block) => block.text).join("\n"),
        isError: result.isError === true,
      };
    },
    catch: (cause) => new InfrastructureException({ cause }),
  });
