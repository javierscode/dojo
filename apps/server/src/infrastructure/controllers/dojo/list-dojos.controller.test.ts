import { type DojoDto, DojoId, DojoTopic } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { DateTime, Effect, Layer, Option, Ref } from "effect";
import { TestClock } from "effect/testing";
import * as SessionSupervisor from "../../../application/supervisors/session/session.supervisor";
import { Connection } from "../../../domain/entities/connection.entity";
import * as DojoMother from "../../../domain/entities/dojo.mother";
import * as InMemoryClientEventRepository from "../../repositories/client-event/in-memory-client-event.repository";
import * as InMemoryLearningRecordRepository from "../../repositories/files/in-memory-learning-record.repository";
import * as InMemoryConnectionRepository from "../../repositories/connection/in-memory-connection.repository";
import * as InMemoryDojoRepository from "../../repositories/dojo/in-memory-dojo.repository";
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
            },
            {
              id: (a.body as DojoDto).id,
              name: "A",
              phase: "planning",
              turn: "tutor",
              model: null,
              effort: null,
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
            },
          ],
        });
      }).pipe(Effect.provide(fakes())),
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
