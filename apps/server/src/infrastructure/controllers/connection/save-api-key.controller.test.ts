import { type DojoDto, DojoId } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Effect, Layer, Option, Redacted, Ref } from "effect";
import * as SessionSupervisor from "@/application/supervisors/session/session.supervisor";
import { Connection } from "@/domain/entities/connection.entity";
import type { Credentials } from "@/domain/value-objects/credentials.vo";
import { SessionNativeId } from "@/domain/value-objects/session-native-id.vo";
import * as InMemoryClientEventRepository from "@/infrastructure/repositories/client-event/in-memory-client-event.repository";
import * as InMemoryLearningRecordRepository from "@/infrastructure/repositories/files/in-memory-learning-record.repository";
import * as InMemoryMissionRepository from "@/infrastructure/repositories/files/in-memory-mission.repository";
import * as InMemoryMcpServerRepository from "@/infrastructure/repositories/mcp-server/in-memory-mcp-server.repository";
import * as InMemoryLessonProgressRepository from "@/infrastructure/repositories/lesson/in-memory-lesson-progress.repository";
import * as InMemoryConnectionRepository from "@/infrastructure/repositories/connection/in-memory-connection.repository";
import * as InMemoryDojoRepository from "@/infrastructure/repositories/dojo/in-memory-dojo.repository";
import * as InMemoryProviderRepository from "@/infrastructure/repositories/provider/in-memory-provider.repository";
import * as InMemoryTranscriptRepository from "@/infrastructure/repositories/transcript/in-memory-transcript.repository";
import { createDojoController } from "@/infrastructure/controllers/dojo/create-dojo.controller";
import { sendMessageController } from "@/infrastructure/controllers/session/send-message.controller";
import { saveApiKeyController } from "./save-api-key.controller";

describe("saveApiKeyController", () => {
  describe("given a valid request", () => {
    it.effect("should save the key and put it in use", () =>
      Effect.gen(function* () {
        // Given
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
        yield* Ref.set(provider.answers["api-key"], "passed");

        // When
        const response = yield* saveApiKeyController({ key: "sk-ant-good" });

        // Then
        expect(response).toEqual({ status: 200, body: { inUse: "api-key", hasApiKey: true } });
        expect(yield* sideEffects()).toEqual({
          connection: { inUse: Option.some("api-key"), apiKey: Option.some("sk-ant-good") },
          checks: [{ method: "api-key", apiKey: "sk-ant-good" }],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given the Claude Code login in use", () => {
    it.effect("should switch to the key", () =>
      Effect.gen(function* () {
        // Given
        const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore;
        yield* Ref.set(
          connections.connection,
          new Connection({ inUse: Option.some("claude-code"), apiKey: Option.none() }),
        );
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
        yield* Ref.set(provider.answers["api-key"], "passed");

        // When
        const response = yield* saveApiKeyController({ key: "sk-ant-good" });

        // Then
        expect(response).toEqual({ status: 200, body: { inUse: "api-key", hasApiKey: true } });
        expect(yield* storedConnection()).toEqual({
          inUse: Option.some("api-key"),
          apiKey: Option.some("sk-ant-good"),
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a Dojo on the Claude Code login, on the learner's turn", () => {
    it.effect("should close its session and resume it with the new key on the next send", () =>
      Effect.gen(function* () {
        // Given
        const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore;
        yield* Ref.set(
          connections.connection,
          new Connection({ inUse: Option.some("claude-code"), apiKey: Option.none() }),
        );
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
        yield* provider.script([
          { _tag: "SessionStarted", nativeId: SessionNativeId.make("n1") },
          { _tag: "TurnEnded", reason: "completed" },
        ]);
        const created = yield* createDojoController({ topic: "Rust para firmware" });
        const dojoId = DojoId.make((created.body as DojoDto).id);
        yield* InMemoryClientEventRepository.awaitPublished(2);

        // When
        yield* saveApiKeyController({ key: "sk-ant-good" });
        const closedOnSave = (yield* provider.sessions).map((session) => session.closed);
        yield* sendMessageController({ dojoId, segments: [{ _tag: "Text", text: "¿Y ahora?" }] });

        // Then
        expect({
          closedOnSave,
          sessions: (yield* provider.sessions).map(({ spec, closed }) => ({
            resume: spec.resume,
            credentials: observeCredentials(spec.credentials),
            closed,
          })),
        }).toEqual({
          closedOnSave: [true],
          sessions: [
            { resume: Option.none(), credentials: { method: "claude-code" }, closed: true },
            {
              resume: Option.some("n1"),
              credentials: { method: "api-key", apiKey: "sk-ant-good" },
              closed: false,
            },
          ],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a stored connection that cannot be read", () => {
    it.effect("should save the key over it and put it in use", () =>
      Effect.gen(function* () {
        // Given
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
        yield* Ref.set(provider.answers["api-key"], "passed");

        // When
        const response = yield* saveApiKeyController({ key: "sk-ant-good" });

        // Then
        expect(response).toEqual({ status: 200, body: { inUse: "api-key", hasApiKey: true } });
        expect(yield* sideEffects()).toEqual({
          connection: { inUse: Option.some("api-key"), apiKey: Option.some("sk-ant-good") },
          checks: [{ method: "api-key", apiKey: "sk-ant-good" }],
        });
      }).pipe(
        Effect.provide(
          withSupervisor(
            InMemoryConnectionRepository.layerUnreadable,
            InMemoryProviderRepository.layer,
          ),
        ),
      ),
    );
  });

  describe("given a key Anthropic rejects", () => {
    it.effect("should fail to save it, changing nothing", () =>
      Effect.gen(function* () {
        // Given
        const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore;
        yield* Ref.set(
          connections.connection,
          new Connection({ inUse: Option.some("claude-code"), apiKey: Option.none() }),
        );
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
        yield* Ref.set(provider.answers["api-key"], "invalid-key");

        // When
        const response = yield* saveApiKeyController({ key: "sk-ant-bad" });

        // Then
        expect(response).toEqual({ status: 422, body: { _tag: "InvalidApiKey" } });
        expect(yield* sideEffects()).toEqual({
          connection: { inUse: Option.some("claude-code"), apiKey: Option.none() },
          checks: [{ method: "api-key", apiKey: "sk-ant-bad" }],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given an empty key", () => {
    it.effect("should fail to save it, without checking it", () =>
      Effect.gen(function* () {
        // Given
        // the fakes start empty

        // When
        const response = yield* saveApiKeyController({ key: "" });

        // Then
        expect(response).toEqual({ status: 400, body: { _tag: "InvalidRequest" } });
        expect(yield* sideEffects()).toEqual({
          connection: { inUse: Option.none(), apiKey: Option.none() },
          checks: [],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given Anthropic cannot be reached", () => {
    it.effect("should fail to save the key", () =>
      Effect.gen(function* () {
        // Given
        // the failing provider

        // When
        const response = yield* saveApiKeyController({ key: "sk-ant-good" });

        // Then
        expect(response).toEqual({ status: 500, body: { _tag: "InternalError" } });
        expect(yield* storedConnection()).toEqual({ inUse: Option.none(), apiKey: Option.none() });
      }).pipe(
        Effect.provide(
          withSupervisor(
            InMemoryConnectionRepository.layer,
            InMemoryProviderRepository.layerFailing,
          ),
        ),
      ),
    );
  });
});

function fakes() {
  return withSupervisor(InMemoryConnectionRepository.layer, InMemoryProviderRepository.layer);
}

// The controller tells the supervisor once the key is saved, so every test runs one.
function withSupervisor<C, P>(connections: Layer.Layer<C>, provider: Layer.Layer<P>) {
  return SessionSupervisor.layer.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        InMemoryDojoRepository.layer,
        InMemoryTranscriptRepository.layer,
        provider,
        connections,
        InMemoryClientEventRepository.layer,
        InMemoryLearningRecordRepository.layer,
        InMemoryMissionRepository.layer,
        InMemoryMcpServerRepository.layer,
        InMemoryLessonProgressRepository.layer,
      ),
    ),
  );
}

// toEqual sees nothing inside a Redacted, so keys are compared in clear.
const sideEffects = Effect.fn(function* () {
  const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
  return {
    connection: yield* storedConnection(),
    checks: (yield* Ref.get(provider.checks)).map(observeCredentials),
  };
});

const storedConnection = Effect.fn(function* () {
  const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore;
  const connection = yield* Ref.get(connections.connection);
  return { inUse: connection.inUse, apiKey: Option.map(connection.apiKey, Redacted.value) };
});

function observeCredentials(credentials: Credentials) {
  return credentials.method === "api-key"
    ? { method: credentials.method, apiKey: Redacted.value(credentials.apiKey) }
    : credentials;
}
