import { join } from "node:path";
import { ApiKey, type DojoDto, DojoId, DojoTopic } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { DateTime, Effect, Layer, Option, Redacted, Ref } from "effect";
import { TestClock } from "effect/testing";
import * as SessionSupervisor from "../../../application/supervisors/session/session.supervisor";
import teachPrompt from "../../../application/supervisors/session/teach.prompt.md?raw";
import { Connection } from "../../../domain/entities/connection.entity";
import { Dojo, LiveSession } from "../../../domain/entities/dojo.entity";
import * as InMemoryClientEventRepository from "../../repositories/client-event/in-memory-client-event.repository";
import * as InMemoryConnectionRepository from "../../repositories/connection/in-memory-connection.repository";
import * as InMemoryDojoRepository from "../../repositories/dojo/in-memory-dojo.repository";
import * as InMemoryProviderRepository from "../../repositories/provider/in-memory-provider.repository";
import * as InMemoryTranscriptRepository from "../../repositories/transcript/in-memory-transcript.repository";
import { createDojoController } from "./create-dojo.controller";

describe("createDojoController", () => {
  describe("given a valid request", () => {
    it.effect("should create the Dojo and open its first session with the kickoff", () =>
      Effect.gen(function* () {
        // Given
        yield* TestClock.setTime(Date.parse("2026-12-20T12:00:00Z"));
        yield* connect(
          new Connection({ inUse: Option.some("claude-code"), apiKey: Option.none() }),
        );

        // When
        const response = yield* createDojoController({ topic: "Rust para firmware" });

        // Then
        const { dojos, sessions, root } = yield* sideEffects();
        const id = DojoId.make((response.body as DojoDto).id);
        const liveSession = Option.getOrThrow(dojos[0]?.liveSession ?? Option.none());
        expect(response).toEqual({
          status: 201,
          body: {
            id,
            name: "Rust para firmware",
            phase: "planning",
            turn: "tutor",
            model: null,
            effort: null,
          },
        });
        expect({ dojos, sessions }).toEqual({
          dojos: [
            new Dojo({
              id,
              topic: DojoTopic.make("Rust para firmware"),
              liveSession: Option.some(
                new LiveSession({ id: liveSession.id, nativeId: Option.none() }),
              ),
              createdAt: DateTime.makeUnsafe("2026-12-20T12:00:00Z"),
              model: Option.none(),
              effort: Option.none(),
            }),
          ],
          sessions: [
            {
              spec: {
                cwd: join(root, id),
                credentials: { method: "claude-code" },
                systemPrompt: teachPrompt,
                model: Option.none(),
                effort: Option.none(),
                resume: Option.none(),
              },
              received: [
                {
                  text: "Today is 2026-12-20. This is the learner's first session, so there are no earlier lessons.\nThe learner wants to learn: Rust para firmware",
                },
              ],
              changes: [],
              interrupted: false,
              closed: false,
            },
          ],
        });
      }).pipe(Effect.provide(fakes())),
    );

    it.effect("should sign the session in with the API key in use", () =>
      Effect.gen(function* () {
        // Given
        yield* connect(
          new Connection({
            inUse: Option.some("api-key"),
            apiKey: Option.some(Redacted.make(ApiKey.make("sk-ant-good"))),
          }),
        );

        // When
        yield* createDojoController({ topic: "Rust para firmware" });

        // Then
        const { sessions } = yield* sideEffects();
        expect(
          sessions.map(({ spec }) =>
            spec.credentials.method === "api-key"
              ? { method: spec.credentials.method, apiKey: Redacted.value(spec.credentials.apiKey) }
              : spec.credentials,
          ),
        ).toEqual([{ method: "api-key", apiKey: "sk-ant-good" }]);
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given the launcher's model and effort", () => {
    it.effect("should store them and open the first session with them", () =>
      Effect.gen(function* () {
        // Given
        yield* connect(
          new Connection({ inUse: Option.some("claude-code"), apiKey: Option.none() }),
        );

        // When
        const response = yield* createDojoController({
          topic: "Rust para firmware",
          model: "sonnet",
          effort: "xhigh",
        });

        // Then
        const { dojos, sessions } = yield* sideEffects();
        expect({
          body: response.body,
          stored: dojos.map((dojo) => ({ model: dojo.model, effort: dojo.effort })),
          opened: sessions.map(({ spec }) => ({ model: spec.model, effort: spec.effort })),
        }).toEqual({
          body: expect.objectContaining({ model: "sonnet", effort: "xhigh" }),
          stored: [{ model: Option.some("sonnet"), effort: Option.some("xhigh") }],
          opened: [{ model: Option.some("sonnet"), effort: Option.some("xhigh") }],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given an empty topic", () => {
    it.effect("should fail to create the Dojo, creating nothing", () =>
      Effect.gen(function* () {
        // Given
        yield* connect(
          new Connection({ inUse: Option.some("claude-code"), apiKey: Option.none() }),
        );

        // When
        const response = yield* createDojoController({ topic: "   " });

        // Then
        expect(response).toEqual({ status: 400, body: { _tag: "InvalidRequest" } });
        const { dojos, sessions } = yield* sideEffects();
        expect({ dojos, sessions }).toEqual({ dojos: [], sessions: [] });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given no connection in use", () => {
    it.effect("should fail to create the Dojo, creating nothing", () =>
      Effect.gen(function* () {
        // Given
        // the connection store starts with nothing in use

        // When
        const response = yield* createDojoController({ topic: "Rust para firmware" });

        // Then
        expect(response).toEqual({ status: 409, body: { _tag: "NoConnection" } });
        const { dojos, sessions } = yield* sideEffects();
        expect({ dojos, sessions }).toEqual({ dojos: [], sessions: [] });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given the Dojo folder cannot be written", () => {
    it.effect("should fail to create the Dojo, opening no session", () =>
      Effect.gen(function* () {
        // Given
        yield* connect(
          new Connection({ inUse: Option.some("claude-code"), apiKey: Option.none() }),
        );

        // When
        const response = yield* createDojoController({ topic: "Rust para firmware" });

        // Then
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
        expect({ response, sessions: yield* provider.sessions }).toEqual({
          response: { status: 500, body: { _tag: "InternalError" } },
          sessions: [],
        });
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
              ),
            ),
          ),
        ),
      ),
    );
  });

  describe("given Claude cannot be started", () => {
    it.effect("should fail to create the Dojo", () =>
      Effect.gen(function* () {
        // Given
        yield* connect(
          new Connection({ inUse: Option.some("claude-code"), apiKey: Option.none() }),
        );

        // When
        const response = yield* createDojoController({ topic: "Rust para firmware" });

        // Then
        expect(response).toEqual({ status: 500, body: { _tag: "InternalError" } });
      }).pipe(
        Effect.provide(
          SessionSupervisor.layer.pipe(
            Layer.provideMerge(
              Layer.mergeAll(
                InMemoryDojoRepository.layer,
                InMemoryProviderRepository.layerFailing,
                InMemoryConnectionRepository.layer,
                InMemoryTranscriptRepository.layer,
                InMemoryClientEventRepository.layer,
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
      ),
    ),
  );
}

const connect = Effect.fn(function* (connection: Connection) {
  const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore;
  yield* Ref.set(connections.connection, connection);
});

const sideEffects = Effect.fn(function* () {
  const dojos = yield* InMemoryDojoRepository.InMemoryDojoStore;
  const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
  return {
    dojos: yield* Ref.get(dojos.dojos),
    sessions: yield* provider.sessions,
    root: dojos.root,
  };
});
