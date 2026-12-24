import { type DojoDto, DojoId } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { DateTime, Effect, Layer, Option, Ref } from "effect";
import { TestClock } from "effect/testing";
import * as SessionSupervisor from "@/application/supervisors/session/session.supervisor";
import { Connection } from "@/domain/entities/connection.entity";
import * as DojoMother from "@/domain/entities/dojo.mother";
import type { ProviderEvent } from "@/domain/repositories/provider.repository";
import { SessionNativeId } from "@/domain/value-objects/session-native-id.vo";
import * as InMemoryClientEventRepository from "@/infrastructure/repositories/client-event/in-memory-client-event.repository";
import * as InMemoryConnectionRepository from "@/infrastructure/repositories/connection/in-memory-connection.repository";
import * as InMemoryDojoRepository from "@/infrastructure/repositories/dojo/in-memory-dojo.repository";
import * as InMemoryLearningRecordRepository from "@/infrastructure/repositories/files/in-memory-learning-record.repository";
import * as InMemoryMissionRepository from "@/infrastructure/repositories/files/in-memory-mission.repository";
import * as InMemoryLessonProgressRepository from "@/infrastructure/repositories/lesson/in-memory-lesson-progress.repository";
import * as InMemoryMcpServerRepository from "@/infrastructure/repositories/mcp-server/in-memory-mcp-server.repository";
import * as InMemoryProviderRepository from "@/infrastructure/repositories/provider/in-memory-provider.repository";
import * as InMemoryTranscriptRepository from "@/infrastructure/repositories/transcript/in-memory-transcript.repository";
import { sendMessageController } from "@/infrastructure/controllers/session/send-message.controller";
import { archiveDojoController } from "./archive-dojo.controller";
import { createDojoController } from "./create-dojo.controller";
import { listDojosController } from "./list-dojos.controller";
import { restoreDojoController } from "./restore-dojo.controller";

describe("restoreDojoController", () => {
  describe("given a valid request for a Dojo archived while its tutor worked", () => {
    it.effect("should restore it as it was, opening no session", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* archivedDojo();

        // When
        const response = yield* restoreDojoController({ dojoId });

        // Then
        const dojos = yield* InMemoryDojoRepository.InMemoryDojoStore;
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
        expect({
          response,
          archived: (yield* Ref.get(dojos.dojos)).map((dojo) => dojo.archived),
          sessions: (yield* provider.sessions).map((session) => session.closed),
          listed: (yield* listDojosController({})).body,
        }).toEqual({
          response: { status: 200, body: {} },
          archived: [false],
          sessions: [true],
          listed: [
            {
              id: dojoId,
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

    it.effect("should resume its session by its native id on the learner's next message", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* archivedDojo();
        yield* restoreDojoController({ dojoId });

        // When
        yield* sendMessageController({ dojoId, segments: [{ _tag: "Text", text: "Sigamos" }] });

        // Then
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
        expect(
          (yield* provider.sessions).map(({ spec, sends, closed }) => ({
            resume: spec.resume,
            sends,
            closed,
          })),
        ).toEqual([
          { resume: Option.none(), sends: [[KICKOFF]], closed: true },
          { resume: Option.some("n1"), sends: [[{ text: "Sigamos" }]], closed: false },
        ]);
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given an unknown Dojo", () => {
    it.effect("should fail to restore it", () =>
      Effect.gen(function* () {
        // Given
        const dojos = yield* InMemoryDojoRepository.InMemoryDojoStore;
        yield* Ref.set(dojos.dojos, [DojoMother.create({ id: RUST, archived: true })]);

        // When
        const response = yield* restoreDojoController({ dojoId: BREAD });

        // Then
        expect({ response, stored: yield* Ref.get(dojos.dojos) }).toEqual({
          response: { status: 404, body: { _tag: "DojoNotFound" } },
          stored: [DojoMother.create({ id: RUST, archived: true })],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a Dojo id that is not one", () => {
    it.effect("should fail to restore", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = "../rust";

        // When
        const response = yield* restoreDojoController({ dojoId });

        // Then
        expect(response).toEqual({ status: 400, body: { _tag: "InvalidRequest" } });
      }).pipe(Effect.provide(fakes())),
    );
  });
});

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");
const BREAD = DojoId.make("9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d");
const AT = DateTime.makeUnsafe("2026-12-20T12:00:00Z");

const KICKOFF = {
  text: "Today is 2026-12-20. This is the learner's first session, so there are no earlier lessons.\nThe learner wants to learn: Rust para firmware",
};

// The tutor's first reply, still being written.
const OPEN_TURN: ReadonlyArray<ProviderEvent> = [
  { _tag: "SessionStarted", nativeId: SessionNativeId.make("n1") },
  { _tag: "TextDelta", text: "Hola" },
];

function fakes() {
  return SessionSupervisor.layer.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        InMemoryDojoRepository.layer,
        InMemoryTranscriptRepository.layer,
        InMemoryProviderRepository.layer,
        InMemoryConnectionRepository.layer,
        InMemoryClientEventRepository.layer,
        InMemoryLearningRecordRepository.layer,
        InMemoryMissionRepository.layer,
        InMemoryMcpServerRepository.layer,
        InMemoryLessonProgressRepository.layer,
      ),
    ),
  );
}

// A Dojo archived while its tutor was still writing its first reply.
const archivedDojo = Effect.fn(function* () {
  yield* TestClock.setTime(AT.epochMilliseconds);
  const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore;
  yield* Ref.set(
    connections.connection,
    new Connection({ inUse: Option.some("claude-code"), apiKey: Option.none() }),
  );
  const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
  yield* provider.script(OPEN_TURN);
  const response = yield* createDojoController({ topic: "Rust para firmware" });
  yield* InMemoryClientEventRepository.awaitPublished(2);
  const dojoId = DojoId.make((response.body as DojoDto).id);
  yield* archiveDojoController({ dojoId });
  return dojoId;
});
