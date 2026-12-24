import { type DojoDto, DojoId, DojoTopic, SessionId, type Turn } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { DateTime, Effect, Layer, Option, Ref, Stream, SubscriptionRef } from "effect";
import { TestClock } from "effect/testing";
import * as SessionSupervisor from "@/application/supervisors/session/session.supervisor";
import { Connection } from "@/domain/entities/connection.entity";
import { LiveSession } from "@/domain/entities/dojo.entity";
import * as DojoMother from "@/domain/entities/dojo.mother";
import * as LessonProgressMother from "@/domain/entities/lesson-progress.mother";
import { Mission } from "@/domain/entities/mission.entity";
import type { ProviderEvent } from "@/domain/repositories/provider.repository";
import * as InMemoryClientEventRepository from "@/infrastructure/repositories/client-event/in-memory-client-event.repository";
import * as InMemoryLearningRecordRepository from "@/infrastructure/repositories/files/in-memory-learning-record.repository";
import * as InMemoryConnectionRepository from "@/infrastructure/repositories/connection/in-memory-connection.repository";
import * as InMemoryDojoRepository from "@/infrastructure/repositories/dojo/in-memory-dojo.repository";
import * as InMemoryMissionRepository from "@/infrastructure/repositories/files/in-memory-mission.repository";
import * as InMemoryLessonProgressRepository from "@/infrastructure/repositories/lesson/in-memory-lesson-progress.repository";
import * as InMemoryMcpServerRepository from "@/infrastructure/repositories/mcp-server/in-memory-mcp-server.repository";
import * as InMemoryProviderRepository from "@/infrastructure/repositories/provider/in-memory-provider.repository";
import * as InMemoryTranscriptRepository from "@/infrastructure/repositories/transcript/in-memory-transcript.repository";
import { getTranscriptController } from "@/infrastructure/controllers/session/get-transcript.controller";
import { createDojoController } from "./create-dojo.controller";
import { listDojosController } from "./list-dojos.controller";

describe("listDojosController", () => {
  describe("given a valid request", () => {
    it.effect("should list the Dojos newest first", () =>
      Effect.gen(function* () {
        // Given
        yield* TestClock.setTime(Date.parse("2026-12-20T12:00:00Z"));
        yield* connect();
        const a = yield* createDojoController({ topic: "A" });
        yield* TestClock.adjust("1 second");
        const b = yield* createDojoController({ topic: "B", model: "sonnet", effort: "high" });

        // When
        const response = yield* listDojosController({});

        // Then
        expect(response).toEqual({
          status: 200,
          body: [
            {
              id: (b.body as DojoDto).id,
              name: "B",
              phase: "planning",
              turn: "tutor",
              model: "sonnet",
              effort: "high",
              missionSaved: false,
              archived: false,
            },
            {
              id: (a.body as DojoDto).id,
              name: "A",
              phase: "planning",
              turn: "tutor",
              model: null,
              effort: null,
              missionSaved: false,
              archived: false,
            },
          ],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given Dojos in each phase and turn, one of them archived", () => {
    it.effect("should give each its phase, turn and archived flag", () =>
      Effect.gen(function* () {
        // Given
        yield* TestClock.setTime(Date.parse("2026-12-20T12:00:00Z"));
        yield* connect();
        const rust = yield* createDojo("Rust");
        yield* publishLiveSessionLesson(rust);
        yield* TestClock.adjust("1 second");
        const go = yield* createDojo("Go");
        yield* emitTo(1, [{ _tag: "TurnEnded", reason: "completed" }]);
        yield* awaitTurn(go, "learner");
        const dojos = yield* InMemoryDojoRepository.InMemoryDojoStore;
        yield* Ref.update(dojos.dojos, (all) => [
          ...all,
          DojoMother.create({
            id: BREAD,
            topic: DojoTopic.make("pan de masa madre"),
            createdAt: DateTime.makeUnsafe("2026-12-19T09:00:00Z"),
            archived: true,
          }),
        ]);

        // When
        const response = yield* listDojosController({});

        // Then
        expect(response).toEqual({
          status: 200,
          body: [
            {
              id: go,
              name: "Go",
              phase: "planning",
              turn: "learner",
              model: null,
              effort: null,
              missionSaved: false,
              archived: false,
            },
            {
              id: rust,
              name: "Rust",
              phase: "studying",
              turn: "tutor",
              model: null,
              effort: null,
              missionSaved: false,
              archived: false,
            },
            {
              id: BREAD,
              name: "pan de masa madre",
              phase: "planning",
              turn: "learner",
              model: null,
              effort: null,
              missionSaved: false,
              archived: true,
            },
          ],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given the learner opens another Dojo while a tutor works", () => {
    it.effect("should keep the first session open, its events landing in its transcript", () =>
      Effect.gen(function* () {
        // Given
        yield* TestClock.setTime(Date.parse("2026-12-20T12:00:00Z"));
        yield* connect();
        const rust = yield* createDojo("Rust");
        yield* TestClock.adjust("1 second");
        const go = yield* createDojo("Go");
        yield* emitTo(1, [{ _tag: "TurnEnded", reason: "completed" }]);
        yield* awaitTurn(go, "learner");

        // When
        yield* listDojosController({});
        yield* getTranscriptController({ dojoId: go });
        yield* emitTo(0, [
          { _tag: "TextDelta", text: "Ownership first." },
          { _tag: "TurnEnded", reason: "completed" },
        ]);
        yield* awaitTurn(rust, "learner");

        // Then
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
        const transcript = yield* getTranscriptController({ dojoId: rust });
        expect({
          closed: (yield* provider.sessions).map((session) => session.closed),
          transcript: transcript.body,
        }).toEqual({
          closed: [false, false],
          transcript: expect.objectContaining({
            turn: "learner",
            items: [{ kind: "message", role: "tutor", text: "Ownership first." }],
          }),
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a Dojo from an earlier launch, with no session open", () => {
    it.effect("should list it as the learner's turn", () =>
      Effect.gen(function* () {
        // Given
        const dojos = yield* InMemoryDojoRepository.InMemoryDojoStore;
        yield* Ref.set(dojos.dojos, [
          DojoMother.create({
            id: DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f"),
            topic: DojoTopic.make("Rust para firmware"),
            liveSession: Option.none(),
            createdAt: DateTime.makeUnsafe("2026-12-19T09:00:00Z"),
          }),
        ]);

        // When
        const response = yield* listDojosController({});

        // Then
        expect(response).toEqual({
          status: 200,
          body: [
            {
              id: "0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f",
              name: "Rust para firmware",
              phase: "planning",
              turn: "learner",
              model: null,
              effort: null,
              missionSaved: false,
              archived: false,
            },
          ],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a Dojo whose mission meets its contract", () => {
    it.effect("should name it after the mission's heading", () =>
      Effect.gen(function* () {
        // Given
        yield* seedRust(MISSION);

        // When
        const response = yield* listDojosController({});

        // Then
        expect(response).toEqual({
          status: 200,
          body: [
            {
              id: RUST,
              name: "Rust para firmware en ESP32",
              phase: "planning",
              turn: "learner",
              model: null,
              effort: null,
              missionSaved: true,
              archived: false,
            },
          ],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a Dojo whose mission breaks its contract", () => {
    it.effect("should name it after its topic", () =>
      Effect.gen(function* () {
        // Given
        yield* seedRust("# Rust para firmware en ESP32\nSome text");

        // When
        const response = yield* listDojosController({});

        // Then
        expect(response).toEqual({
          status: 200,
          body: [
            {
              id: RUST,
              name: "Rust para firmware",
              phase: "planning",
              turn: "learner",
              model: null,
              effort: null,
              missionSaved: false,
              archived: false,
            },
          ],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a Dojo whose mission was saved, then broken", () => {
    it.effect("should name it after its topic, and keep it saved", () =>
      Effect.gen(function* () {
        // Given
        yield* seedRust("# Rust para firmware en ESP32\nSome text", true);

        // When
        const response = yield* listDojosController({});

        // Then
        expect(response).toEqual({
          status: 200,
          body: [
            {
              id: RUST,
              name: "Rust para firmware",
              phase: "planning",
              turn: "learner",
              model: null,
              effort: null,
              missionSaved: true,
              archived: false,
            },
          ],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given the live session's lesson published and not finished", () => {
    it.effect("should list the Dojo as studying", () =>
      Effect.gen(function* () {
        // Given
        yield* seedLiveSessionLesson(SESSION);

        // When
        const response = yield* listDojosController({});

        // Then
        expect(response).toEqual({
          status: 200,
          body: [
            {
              id: RUST,
              name: "Rust para firmware",
              phase: "studying",
              turn: "learner",
              model: null,
              effort: null,
              missionSaved: false,
              archived: false,
            },
          ],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given only an earlier session's lesson published", () => {
    it.effect("should list the Dojo as planning", () =>
      Effect.gen(function* () {
        // Given
        yield* seedLiveSessionLesson(SessionId.make("1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f"));

        // When
        const response = yield* listDojosController({});

        // Then
        expect(response).toEqual({
          status: 200,
          body: [
            {
              id: RUST,
              name: "Rust para firmware",
              phase: "planning",
              turn: "learner",
              model: null,
              effort: null,
              missionSaved: false,
              archived: false,
            },
          ],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a Dojo whose mission cannot be read", () => {
    it.effect("should still list it, named after its topic", () =>
      Effect.gen(function* () {
        // Given
        const dojos = yield* InMemoryDojoRepository.InMemoryDojoStore;
        yield* Ref.set(dojos.dojos, [
          DojoMother.create({ id: RUST, topic: DojoTopic.make("Rust para firmware") }),
        ]);

        // When
        const response = yield* listDojosController({});

        // Then
        expect(response).toEqual({
          status: 200,
          body: [
            {
              id: RUST,
              name: "Rust para firmware",
              phase: "planning",
              turn: "learner",
              model: null,
              effort: null,
              missionSaved: false,
              archived: false,
            },
          ],
        });
      }).pipe(
        Effect.provide(
          SessionSupervisor.layer.pipe(
            Layer.provideMerge(
              Layer.mergeAll(
                InMemoryDojoRepository.layer,
                InMemoryProviderRepository.layer,
                InMemoryConnectionRepository.layer,
                InMemoryTranscriptRepository.layer,
                InMemoryClientEventRepository.layer,
                InMemoryLearningRecordRepository.layer,
                InMemoryMissionRepository.layerFailing,
                InMemoryMcpServerRepository.layer,
                InMemoryLessonProgressRepository.layer,
              ),
            ),
          ),
        ),
      ),
    );
  });

  describe("given a Dojo whose lessons cannot be read", () => {
    it.effect("should still list it, as planning", () =>
      Effect.gen(function* () {
        // Given
        const dojos = yield* InMemoryDojoRepository.InMemoryDojoStore;
        yield* Ref.set(dojos.dojos, [
          DojoMother.create({
            id: RUST,
            topic: DojoTopic.make("Rust para firmware"),
            liveSession: Option.some(new LiveSession({ id: SESSION, nativeId: Option.none() })),
          }),
        ]);

        // When
        const response = yield* listDojosController({});

        // Then
        expect(response).toEqual({
          status: 200,
          body: [
            {
              id: RUST,
              name: "Rust para firmware",
              phase: "planning",
              turn: "learner",
              model: null,
              effort: null,
              missionSaved: false,
              archived: false,
            },
          ],
        });
      }).pipe(
        Effect.provide(
          SessionSupervisor.layer.pipe(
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
                InMemoryLessonProgressRepository.layerFailing,
              ),
            ),
          ),
        ),
      ),
    );
  });

  describe("given the Dojos cannot be read", () => {
    it.effect("should fail to list them", () =>
      Effect.gen(function* () {
        // Given
        // the Dojo store is failing

        // When
        const response = yield* listDojosController({});

        // Then
        expect(response).toEqual({ status: 500, body: { _tag: "InternalError" } });
      }).pipe(
        Effect.provide(
          SessionSupervisor.layer.pipe(
            Layer.provideMerge(
              Layer.mergeAll(
                InMemoryDojoRepository.layerFailing,
                InMemoryProviderRepository.layer,
                InMemoryConnectionRepository.layer,
                InMemoryTranscriptRepository.layer,
                InMemoryClientEventRepository.layer,
                InMemoryLearningRecordRepository.layer,
                InMemoryMissionRepository.layer,
                InMemoryMcpServerRepository.layer,
                InMemoryLessonProgressRepository.layer,
              ),
            ),
          ),
        ),
      ),
    );
  });
});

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
      ),
    ),
  );
}

const connect = Effect.fn(function* () {
  const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore;
  yield* Ref.set(
    connections.connection,
    new Connection({ inUse: Option.some("claude-code"), apiKey: Option.none() }),
  );
});

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");
const BREAD = DojoId.make("9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d");

const createDojo = Effect.fn(function* (topic: string) {
  const response = yield* createDojoController({ topic });
  return DojoId.make((response.body as DojoDto).id);
});

// The fake provider's sessions, by the order they opened.
const emitTo = Effect.fn(function* (session: number, events: ReadonlyArray<ProviderEvent>) {
  const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
  yield* provider.emit(events, session);
});

// The supervisor reads the tutor's events on a fiber of its own, and the test clock never moves.
const awaitTurn = Effect.fn(function* (dojoId: DojoId, turn: Turn) {
  const store = yield* InMemoryClientEventRepository.InMemoryClientEventStore;
  yield* SubscriptionRef.changes(store.published).pipe(
    Stream.filter((all) =>
      all.some(({ event }) => isEqual(event, { _tag: "TurnChanged", dojoId, turn })),
    ),
    Stream.runHead,
  );
});

function isEqual(event: unknown, expected: { _tag: string; dojoId: DojoId; turn: Turn }) {
  const actual = event as Partial<typeof expected>;
  return (
    actual._tag === expected._tag &&
    actual.dojoId === expected.dojoId &&
    actual.turn === expected.turn
  );
}

// The live session's lesson is published, so the Dojo is studying.
const publishLiveSessionLesson = Effect.fn(function* (dojoId: DojoId) {
  const dojos = yield* InMemoryDojoRepository.InMemoryDojoStore;
  const dojo = (yield* Ref.get(dojos.dojos)).find((stored) => stored.id === dojoId);
  const session = Option.getOrThrow(dojo?.liveSession ?? Option.none());
  const progress = yield* InMemoryLessonProgressRepository.InMemoryLessonProgressStore;
  yield* Ref.update(progress.progress, (all) =>
    new Map(all).set(dojoId, [LessonProgressMother.create({ sessionId: session.id })]),
  );
});

const MISSION = [
  "# Rust para firmware en ESP32",
  "Quiero llevar mi firmware de C a Rust.",
  "## Success looks like",
  "- Un blinky.",
  "## Constraints",
  "- 5 horas por semana.",
  "## Out of scope",
  "- Bluetooth.",
  "",
].join("\n");

const seedRust = Effect.fn(function* (mission: string, missionSaved = false) {
  const dojos = yield* InMemoryDojoRepository.InMemoryDojoStore;
  yield* Ref.set(dojos.dojos, [
    DojoMother.create({ id: RUST, topic: DojoTopic.make("Rust para firmware"), missionSaved }),
  ]);
  const missions = yield* InMemoryMissionRepository.InMemoryMissionStore;
  yield* Ref.set(missions.missions, new Map([[RUST, new Mission({ text: mission })]]));
});

const SESSION = SessionId.make("5b8f7c1e-2d3a-4b6c-9e8f-1a2b3c4d5e6f");

const seedLiveSessionLesson = Effect.fn(function* (publishedBy: SessionId) {
  const dojos = yield* InMemoryDojoRepository.InMemoryDojoStore;
  yield* Ref.set(dojos.dojos, [
    DojoMother.create({
      id: RUST,
      topic: DojoTopic.make("Rust para firmware"),
      liveSession: Option.some(new LiveSession({ id: SESSION, nativeId: Option.none() })),
    }),
  ]);
  const progress = yield* InMemoryLessonProgressRepository.InMemoryLessonProgressStore;
  yield* Ref.set(
    progress.progress,
    new Map([[RUST, [LessonProgressMother.create({ sessionId: publishedBy })]]]),
  );
});
