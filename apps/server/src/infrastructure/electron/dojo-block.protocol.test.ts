import { join } from "node:path";
import { type DojoDto, DojoId } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Effect, Layer, Option, Ref, Stream, SubscriptionRef } from "effect";
import * as SessionSupervisor from "@/application/supervisors/session/session.supervisor";
import { Connection } from "@/domain/entities/connection.entity";
import type { LessonFile } from "@/domain/entities/lesson-file.entity";
import * as LessonFileMother from "@/domain/entities/lesson-file.mother";
import type { LessonProgress } from "@/domain/entities/lesson-progress.entity";
import * as LessonProgressMother from "@/domain/entities/lesson-progress.mother";
import type { ProviderEvent } from "@/domain/repositories/provider.repository";
import { SessionNativeId } from "@/domain/value-objects/session-native-id.vo";
import { createDojoController } from "@/infrastructure/controllers/dojo/create-dojo.controller";
import * as InMemoryClientEventRepository from "@/infrastructure/repositories/client-event/in-memory-client-event.repository";
import * as InMemoryConnectionRepository from "@/infrastructure/repositories/connection/in-memory-connection.repository";
import * as InMemoryDojoRepository from "@/infrastructure/repositories/dojo/in-memory-dojo.repository";
import * as InMemoryLearningRecordRepository from "@/infrastructure/repositories/files/in-memory-learning-record.repository";
import * as InMemoryMissionRepository from "@/infrastructure/repositories/files/in-memory-mission.repository";
import * as InMemoryLessonFileRepository from "@/infrastructure/repositories/lesson/in-memory-lesson-file.repository";
import * as InMemoryLessonProgressRepository from "@/infrastructure/repositories/lesson/in-memory-lesson-progress.repository";
import * as InMemoryMcpServerRepository from "@/infrastructure/repositories/mcp-server/in-memory-mcp-server.repository";
import * as InMemoryProviderRepository from "@/infrastructure/repositories/provider/in-memory-provider.repository";
import * as InMemoryTranscriptRepository from "@/infrastructure/repositories/transcript/in-memory-transcript.repository";
import { BLOCK_BRIDGE_SCRIPT } from "./block-bridge.script";
import { BLOCK_THEME_CSS } from "./block-theme.css";
import { handleDojoBlock } from "./dojo-block.protocol";

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

const CSP =
  "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' https:; style-src 'unsafe-inline' https:; img-src https: data: blob:; font-src https: data:; connect-src https:";

describe("handleDojoBlock", () => {
  describe("given a valid request for a block of lesson 1", () => {
    it.effect("should serve the theme, the bridge and the block's HTML under the block's CSP", () =>
      Effect.gen(function* () {
        // Given
        yield* seedLessons([LessonFileMother.create()]);

        // When
        const response = yield* handleDojoBlock({ url: `dojo-block://${RUST}/1/order` });

        // Then
        expect(yield* read(response)).toEqual({
          status: 200,
          contentType: "text/html; charset=utf-8",
          csp: CSP,
          body: page('<div id="app"></div>'),
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given lesson 1 finished, its answer block answered and a figure with a UI state", () => {
    it.effect("should start the answer block with its answer and state, read-only", () =>
      Effect.gen(function* () {
        // Given
        yield* seedLessons([WITH_FIGURE]);
        yield* seedProgress([FINISHED]);

        // When
        const response = yield* handleDojoBlock({ url: `dojo-block://${RUST}/1/order` });

        // Then
        expect((yield* read(response)).body).toEqual(
          page(
            '<div id="app"></div>',
            '{"answerable":true,"answer":[3,1,0,2],"state":{"step":2},"readOnly":true}',
          ),
        );
      }).pipe(Effect.provide(fakes())),
    );

    it.effect("should start the figure with its state, live, and unable to answer", () =>
      Effect.gen(function* () {
        // Given
        yield* seedLessons([WITH_FIGURE]);
        yield* seedProgress([FINISHED]);

        // When
        const response = yield* handleDojoBlock({ url: `dojo-block://${RUST}/1/fig` });

        // Then
        expect((yield* read(response)).body).toEqual(
          page(
            "<canvas></canvas>",
            '{"answerable":false,"answer":null,"state":{"zoom":2},"readOnly":false}',
          ),
        );
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given an answer that holds markup", () => {
    it.effect("should keep it from closing the script it starts the block with", () =>
      Effect.gen(function* () {
        // Given
        yield* seedLessons([WITH_FIGURE]);
        yield* seedProgress([
          LessonProgressMother.create({
            answers: { order: { value: "</script><script>alert(1)</script>" } },
          }),
        ]);

        // When
        const response = yield* handleDojoBlock({ url: `dojo-block://${RUST}/1/order` });

        // Then
        expect((yield* read(response)).body).toEqual(
          page(
            '<div id="app"></div>',
            '{"answerable":true,"answer":"\\u003c/script>\\u003cscript>alert(1)\\u003c/script>","state":null,"readOnly":false}',
          ),
        );
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a URL that names no block", () => {
    for (const [what, path] of [
      ["a block lesson 1 lacks", "1/missing"],
      ["a lesson that doesn't exist", "9/order"],
      ["a path out of the lesson", "1/..%2F..%2Fdojo.json"],
    ] as const)
      it.effect(`should fail to serve ${what}`, () =>
        Effect.gen(function* () {
          // Given
          yield* seedLessons([LessonFileMother.create()]);

          // When
          const response = yield* handleDojoBlock({ url: `dojo-block://${RUST}/${path}` });

          // Then
          expect((yield* read(response)).status).toEqual(404);
        }).pipe(Effect.provide(fakes())),
      );
  });

  describe("given lesson 2 being written, with one custom block closed and the next still open", () => {
    it.effect("should serve the closed block", () =>
      Effect.gen(function* () {
        // Given
        const { id, folder } = yield* createWithSession();
        yield* writeDraft(join(folder, "lessons/0002-borrowing.md"));

        // When
        const response = yield* handleDojoBlock({ url: `dojo-block://${id}/2/fig` });

        // Then
        expect(yield* read(response)).toEqual({
          status: 200,
          contentType: "text/html; charset=utf-8",
          csp: CSP,
          body: page(
            "<canvas></canvas>",
            '{"answerable":false,"answer":null,"state":null,"readOnly":false}',
          ),
        });
      }).pipe(Effect.provide(fakes())),
    );

    it.effect("should fail to serve the block still open", () =>
      Effect.gen(function* () {
        // Given
        const { id, folder } = yield* createWithSession();
        yield* writeDraft(join(folder, "lessons/0002-borrowing.md"));

        // When
        const response = yield* handleDojoBlock({ url: `dojo-block://${id}/2/late` });

        // Then
        expect((yield* read(response)).status).toEqual(404);
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given lesson 1 published and answered, and the tutor rewriting it in this turn", () => {
    it.effect("should start its answer block with the saved answer and state", () =>
      Effect.gen(function* () {
        // Given
        const { id, folder } = yield* createWithSession();
        yield* seedLessons([WITH_FIGURE], id);
        yield* seedProgress(
          [
            LessonProgressMother.create({
              answers: { order: { value: [3, 1, 0, 2] } },
              uiState: { order: { step: 2 } },
            }),
          ],
          id,
        );
        yield* writeDraft(join(folder, "lessons/0001-ownership.md"), WITH_FIGURE.text);

        // When
        const response = yield* handleDojoBlock({ url: `dojo-block://${id}/1/order` });

        // Then
        expect((yield* read(response)).body).toEqual(
          page(
            '<div id="app"></div>',
            '{"answerable":true,"answer":[3,1,0,2],"state":{"step":2},"readOnly":false}',
          ),
        );
      }).pipe(Effect.provide(fakes())),
    );
  });
});

// The example lesson, whose `order` block records an answer, with a figure after it.
const WITH_FIGURE = LessonFileMother.create({
  text: `${LessonFileMother.EXAMPLE}\n\`\`\`custom id=fig\n<canvas></canvas>\n\`\`\`\n`,
});

const FINISHED = LessonProgressMother.create({
  finished: true,
  answers: { order: { value: [3, 1, 0, 2] } },
  uiState: { order: { step: 2 }, fig: { zoom: 2 } },
});

// A block with nothing saved, as one of a lesson without progress or a draft starts.
const UNTOUCHED = '{"answerable":true,"answer":null,"state":null,"readOnly":false}';

const DRAFT = [
  "---",
  "title: Borrowing",
  "objective: Predict when a borrow ends.",
  "duration: 15",
  "primarySource:",
  "  title: The Rust Book",
  "  url: https://doc.rust-lang.org/book/",
  "---",
  "A borrow lasts until its last use.",
  "",
  "```custom id=fig",
  "<canvas></canvas>",
  "```",
  "",
  "```custom id=late answer",
  "<p>Still being",
].join("\n");

function page(html: string, start: string = UNTOUCHED): string {
  return `<!doctype html><html><head><meta charset="utf-8"><style>${BLOCK_THEME_CSS}</style><script type="application/json" id="dojo-start">${start}</script><script>${BLOCK_BRIDGE_SCRIPT}</script></head><body>${html}</body></html>`;
}

const read = (response: Response) =>
  Effect.promise(async () => ({
    status: response.status,
    contentType: response.headers.get("Content-Type"),
    csp: response.headers.get("Content-Security-Policy"),
    body: await response.text(),
  }));

function fakes() {
  return SessionSupervisor.layer.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        InMemoryDojoRepository.layer,
        InMemoryProviderRepository.layer,
        InMemoryConnectionRepository.layer,
        InMemoryTranscriptRepository.layer,
        InMemoryClientEventRepository.layer,
        InMemoryLearningRecordRepository.layer,
        InMemoryMissionRepository.layer,
        InMemoryMcpServerRepository.layer,
        InMemoryLessonProgressRepository.layer,
        InMemoryLessonFileRepository.layer,
      ),
    ),
  );
}

const seedLessons = Effect.fn(function* (lessons: ReadonlyArray<LessonFile>, dojoId = RUST) {
  yield* InMemoryLessonFileRepository.InMemoryLessonFileStore.use((store) =>
    Ref.set(store.lessons, new Map([[dojoId, lessons]])),
  );
});

const seedProgress = Effect.fn(function* (progress: ReadonlyArray<LessonProgress>, dojoId = RUST) {
  yield* InMemoryLessonProgressRepository.InMemoryLessonProgressStore.use((store) =>
    Ref.set(store.progress, new Map([[dojoId, progress]])),
  );
});

// A Dojo whose first session started, with the folder its tutor writes in.
const createWithSession = Effect.fn(function* () {
  const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore;
  yield* Ref.set(
    connections.connection,
    new Connection({ inUse: Option.some("claude-code"), apiKey: Option.none() }),
  );
  const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
  yield* provider.script([{ _tag: "SessionStarted", nativeId: SessionNativeId.make("n1") }]);
  const response = yield* createDojoController({ topic: "Rust para firmware" });
  const id = DojoId.make((response.body as DojoDto).id);
  const dojos = yield* InMemoryDojoRepository.InMemoryDojoStore;
  return { id, folder: join(dojos.root, id) };
});

// Streams the draft's Write and waits until the client was shown it, so the supervisor holds it.
const writeDraft = Effect.fn(function* (path: string, content = DRAFT) {
  const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
  const write: ProviderEvent = {
    _tag: "FileWriteProgress",
    toolUseId: "toolu_1",
    path,
    content,
  };
  yield* provider.emit([write]);
  const store = yield* InMemoryClientEventRepository.InMemoryClientEventStore;
  yield* SubscriptionRef.changes(store.published).pipe(
    Stream.filter((all) =>
      all.some(({ event }) => (event as { _tag?: unknown })._tag === "DraftUpdated"),
    ),
    Stream.runHead,
  );
});
