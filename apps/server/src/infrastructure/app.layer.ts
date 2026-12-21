import { mkdirSync, realpathSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { BrowserWindow, safeStorage, shell } from "electron";
import { ModelId } from "@dojo/api-schema";
import { Effect, Layer, Ref } from "effect";
import * as SessionSupervisor from "../application/supervisors/session/session.supervisor";
import { ModelInfo } from "../domain/entities/model-info.entity";
import { InfrastructureException } from "../domain/exceptions/infrastructure.exception";
import type { McpConnection } from "../domain/repositories/mcp-server.repository";
import { ProviderRepository, type SessionSpec } from "../domain/repositories/provider.repository";
import * as ElectronClientEventRepository from "./repositories/client-event/electron-client-event.repository";
import * as FsConnectionRepository from "./repositories/connection/fs-connection.repository";
import * as ElectronExternalLinkRepository from "./repositories/external-link/electron-external-link.repository";
import * as FsDojoRepository from "./repositories/dojo/fs-dojo.repository";
import * as FsLearningRecordRepository from "./repositories/files/fs-learning-record.repository";
import * as FsMissionRepository from "./repositories/files/fs-mission.repository";
import * as FsReferenceRepository from "./repositories/files/fs-reference.repository";
import * as FsResourcesRepository from "./repositories/files/fs-resources.repository";
import * as FsLessonFileRepository from "./repositories/lesson/fs-lesson-file.repository";
import * as ClaudeProviderRepository from "./repositories/provider/claude-provider.repository";
import * as InMemoryProviderRepository from "./repositories/provider/in-memory-provider.repository";
import * as FsTranscriptRepository from "./repositories/transcript/fs-transcript.repository";
import * as McpRoutes from "./routes/mcp.routes";

export const appLayer = (options: {
  userData: string;
  claudeExecutable: string | undefined;
  fakeProvider: boolean;
}) => {
  const dojos = FsDojoRepository.layer({ root: dojosRoot(options.userData) });
  return SessionSupervisor.layer.pipe(
    // The MCP server closes after the supervisor, which closes every session first. Without a
    // loopback port no tutor could reach the app's tools, so the app can't run.
    Layer.provideMerge(McpRoutes.tools.pipe(Layer.provideMerge(Layer.orDie(McpRoutes.layer)))),
    Layer.provideMerge(
      Layer.mergeAll(
        FsConnectionRepository.layer({
          path: join(options.userData, "connection.json"),
          encrypt: (plain) => safeStorage.encryptStringAsync(plain),
          decrypt: async (cipher) =>
            (await safeStorage.decryptStringAsync(Buffer.from(cipher))).result,
        }),
        Layer.mergeAll(
          FsTranscriptRepository.layer,
          FsMissionRepository.layer,
          FsResourcesRepository.layer,
          FsLearningRecordRepository.layer,
          FsReferenceRepository.layer,
          FsLessonFileRepository.layer,
        ).pipe(Layer.provideMerge(dojos)),
        ElectronClientEventRepository.layer(() =>
          BrowserWindow.getAllWindows().map((window) => window.webContents),
        ),
        ElectronExternalLinkRepository.layer((url) => shell.openExternal(url)),
        options.fakeProvider
          ? fakeProviderLayer
          : ClaudeProviderRepository.layer({ claudeExecutable: options.claudeExecutable }),
      ),
    ),
  );
};

// The CLI reports paths with symlinks resolved (/var/folders is /private/var/folders on macOS), so
// the Dojo folders must be named the same way for the activity labels to recognise them.
function dojosRoot(userData: string): string {
  mkdirSync(join(userData, "dojos"), { recursive: true });
  return join(realpathSync(userData), "dojos");
}

// Only the first session gets the greeting. The learner's first answers, after the kickoff, have the
// fake write a mission, resources, a learning record and a reference, then propose lesson 1 through
// the app's MCP server, so the views fill in without Claude; every answer ends the tutor's turn.
const fakeProviderLayer = Layer.effect(
  ProviderRepository,
  Effect.gen(function* () {
    const inner = yield* ProviderRepository;
    const store = yield* InMemoryProviderRepository.InMemoryProviderStore;
    const sends = yield* Ref.make(0);
    const answer = (spec: SessionSpec) =>
      Effect.gen(function* () {
        const sent = yield* Ref.updateAndGet(sends, (count) => count + 1);
        if (sent === 1) return;
        if (sent - 2 === FAKE_FILES.length) {
          yield* proposeOverMcp(spec.mcp);
          return yield* store.emit([
            { _tag: "TextDelta", text: FAKE_PROPOSAL_REPLY },
            { _tag: "TurnEnded", reason: "completed" },
          ]);
        }
        const file = FAKE_FILES[sent - 2];
        if (file === undefined)
          return yield* store.emit([
            { _tag: "TextDelta", text: "Noted." },
            { _tag: "TurnEnded", reason: "completed" },
          ]);
        const path = join(spec.cwd, file.name);
        yield* Effect.tryPromise({
          try: () =>
            mkdir(dirname(path), { recursive: true }).then(() => writeFile(path, file.text)),
          catch: (cause) => new InfrastructureException({ cause }),
        });
        yield* store.emit([
          { _tag: "FileWritten", path },
          { _tag: "TextDelta", text: file.reply },
          { _tag: "TurnEnded", reason: "completed" },
        ]);
      });
    return ProviderRepository.of({
      ...inner,
      open: (spec) =>
        Effect.map(inner.open(spec), (session) => ({
          ...session,
          send: (messages) => Effect.andThen(session.send(messages), answer(spec)),
        })),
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

// A stateless MCP server answers a lone tools/call, so the fake needs no MCP client.
const proposeOverMcp = (mcp: McpConnection) =>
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
          params: { name: "propose_lesson", arguments: FAKE_PROPOSAL },
        }),
      });
      if (!response.ok) throw new Error(`propose_lesson answered ${response.status}`);
    },
    catch: (cause) => new InfrastructureException({ cause }),
  });
