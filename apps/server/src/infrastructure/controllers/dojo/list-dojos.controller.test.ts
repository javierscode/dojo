import { type DojoDto, DojoId, DojoTopic } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { DateTime, Effect, Layer, Option, Ref } from "effect";
import { TestClock } from "effect/testing";
import * as SessionSupervisor from "../../../application/supervisors/session/session.supervisor";
import { Connection } from "../../../domain/entities/connection.entity";
import { LiveSession } from "../../../domain/entities/dojo.entity";
import * as DojoMother from "../../../domain/entities/dojo.mother";
import * as LessonProgressMother from "../../../domain/entities/lesson-progress.mother";
import { SessionId } from "../../../domain/value-objects/session-id.vo";
import { Mission } from "../../../domain/entities/mission.entity";
import * as InMemoryClientEventRepository from "../../repositories/client-event/in-memory-client-event.repository";
import * as InMemoryLearningRecordRepository from "../../repositories/files/in-memory-learning-record.repository";
import * as InMemoryConnectionRepository from "../../repositories/connection/in-memory-connection.repository";
import * as InMemoryDojoRepository from "../../repositories/dojo/in-memory-dojo.repository";
import * as InMemoryMissionRepository from "../../repositories/files/in-memory-mission.repository";
import * as InMemoryLessonProgressRepository from "../../repositories/lesson/in-memory-lesson-progress.repository";
import * as InMemoryMcpServerRepository from "../../repositories/mcp-server/in-memory-mcp-server.repository";
import * as InMemoryProviderRepository from "../../repositories/provider/in-memory-provider.repository";
import * as InMemoryTranscriptRepository from "../../repositories/transcript/in-memory-transcript.repository";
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
            },
            {
              id: (a.body as DojoDto).id,
              name: "A",
              phase: "planning",
              turn: "tutor",
              model: null,
              effort: null,
              missionSaved: false,
            },
          ],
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
