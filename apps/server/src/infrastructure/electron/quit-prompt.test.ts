import { type DojoDto, DojoId } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Context, Effect, Exit, Layer, Option, Ref, Scope } from "effect";
import { Connection } from "@/domain/entities/connection.entity";
import type { ProviderEvent } from "@/domain/repositories/provider.repository";
import { SessionNativeId } from "@/domain/value-objects/session-native-id.vo";
import * as SessionSupervisor from "@/application/supervisors/session/session.supervisor";
import { createDojoController } from "@/infrastructure/controllers/dojo/create-dojo.controller";
import * as InMemoryClientEventRepository from "@/infrastructure/repositories/client-event/in-memory-client-event.repository";
import * as InMemoryLearningRecordRepository from "@/infrastructure/repositories/files/in-memory-learning-record.repository";
import * as InMemoryMissionRepository from "@/infrastructure/repositories/files/in-memory-mission.repository";
import * as InMemoryMcpServerRepository from "@/infrastructure/repositories/mcp-server/in-memory-mcp-server.repository";
import * as InMemoryLessonProgressRepository from "@/infrastructure/repositories/lesson/in-memory-lesson-progress.repository";
import * as InMemoryConnectionRepository from "@/infrastructure/repositories/connection/in-memory-connection.repository";
import * as InMemoryDojoRepository from "@/infrastructure/repositories/dojo/in-memory-dojo.repository";
import * as InMemoryProviderRepository from "@/infrastructure/repositories/provider/in-memory-provider.repository";
import * as InMemoryTranscriptRepository from "@/infrastructure/repositories/transcript/in-memory-transcript.repository";
import { quitPrompt } from "./quit-prompt";

describe("quitPrompt", () => {
  describe("given two tutors working", () => {
    it("should ask before quitting, counting both", () => {
      // When
      const prompt = quitPrompt(2);

      // Then
      expect(prompt).toEqual({
        message: "2 tutors are still working. Quit anyway?",
        buttons: ["Quit", "Cancel"],
      });
    });
  });

  describe("given one tutor working", () => {
    it("should ask before quitting, in the singular", () => {
      // When
      const prompt = quitPrompt(1);

      // Then
      expect(prompt).toEqual({
        message: "1 tutor is still working. Quit anyway?",
        buttons: ["Quit", "Cancel"],
      });
    });
  });

  describe("given no tutor working", () => {
    it("should skip asking", () => {
      // When
      const prompt = quitPrompt(0);

      // Then
      expect(prompt).toEqual(null);
    });
  });
});

// What main does on quit: it asks the supervisor how many tutors work, then disposes the runtime.
describe("Quitting Dojo", () => {
  describe("given A's tutor mid-turn and B's on the learner's turn", () => {
    it.effect("should count one tutor working", () =>
      Effect.gen(function* () {
        // Given
        yield* twoDojos();

        // When
        const working = yield* (yield* SessionSupervisor.SessionSupervisor).countWorking;

        // Then
        expect(working).toEqual(1);
      }).pipe(Effect.provide(fakes())),
    );

    it.effect("should mark A's turn stopped on quit when disposed, and leave B's alone", () =>
      Effect.gen(function* () {
        // Given
        const scope = yield* Scope.make();
        const context = yield* Layer.buildWithScope(fakes(), scope);
        const { a, b } = yield* twoDojos().pipe(Effect.provide(context));
        const transcripts = Context.get(
          context,
          InMemoryTranscriptRepository.InMemoryTranscriptStore,
        );
        const provider = Context.get(context, InMemoryProviderRepository.InMemoryProviderStore);
        const eventsOf = (id: DojoId) =>
          Effect.map(Ref.get(transcripts.lines), (lines) =>
            lines.filter((line) => line.dojoId === id).map((line) => line.entry.event),
          );
        const bBefore = yield* eventsOf(b);

        // When
        yield* Scope.close(scope, Exit.void);

        // Then
        expect({
          closed: (yield* provider.sessions).map((session) => session.closed),
          a: yield* eventsOf(a),
          b: yield* eventsOf(b),
        }).toEqual({
          closed: [true, true],
          a: [
            { _tag: "SessionStarted", nativeId: "n1" },
            { _tag: "TutorTextDelta", text: "Hola" },
            { _tag: "TurnEnded", reason: "stopped-on-quit" },
          ],
          b: bBefore,
        });
      }),
    );
  });
});

// A's tutor is still writing its first reply; B's has answered and waits for the learner.
const twoDojos = Effect.fn(function* () {
  yield* connect();
  yield* script([
    { _tag: "SessionStarted", nativeId: SessionNativeId.make("n1") },
    { _tag: "TextDelta", text: "Hola" },
  ]);
  const a = yield* createDojo("Rust para firmware");
  yield* InMemoryClientEventRepository.awaitPublished(2);
  yield* script([
    { _tag: "SessionStarted", nativeId: SessionNativeId.make("n2") },
    { _tag: "TextDelta", text: "¿Qué pan?" },
    { _tag: "TurnEnded", reason: "completed" },
  ]);
  const b = yield* createDojo("Pan de masa madre");
  yield* InMemoryClientEventRepository.awaitPublished(5);
  return { a, b };
});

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

const connect = Effect.fn(function* () {
  const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore;
  yield* Ref.set(
    connections.connection,
    new Connection({ inUse: Option.some("claude-code"), apiKey: Option.none() }),
  );
});

const script = Effect.fn(function* (events: ReadonlyArray<ProviderEvent>) {
  const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
  yield* provider.script(events);
});

const createDojo = Effect.fn(function* (topic: string) {
  const response = yield* createDojoController({ topic });
  return DojoId.make((response.body as DojoDto).id);
});
