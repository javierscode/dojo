import { join } from "node:path";
import { ApiKey, type DojoDto, DojoId, DojoTopic } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { DateTime, Effect, Layer, Option, Redacted, Ref } from "effect";
import { TestClock } from "effect/testing";
import * as SessionSupervisor from "../../../application/supervisors/session/session.supervisor";
import teachPrompt from "../../../application/supervisors/session/teach.prompt.md?raw";
import { Connection } from "../../../domain/entities/connection.entity";
import { Dojo, LiveSession } from "../../../domain/entities/dojo.entity";
import { Mission } from "../../../domain/entities/mission.entity";
import { LearningRecord } from "../../../domain/entities/learning-record.entity";
import type { ProviderEvent } from "../../../domain/repositories/provider.repository";
import { SessionNativeId } from "../../../domain/value-objects/session-native-id.vo";
import * as InMemoryClientEventRepository from "../../repositories/client-event/in-memory-client-event.repository";
import * as InMemoryConnectionRepository from "../../repositories/connection/in-memory-connection.repository";
import * as InMemoryDojoRepository from "../../repositories/dojo/in-memory-dojo.repository";
import * as InMemoryLearningRecordRepository from "../../repositories/files/in-memory-learning-record.repository";
import * as InMemoryMissionRepository from "../../repositories/files/in-memory-mission.repository";
import * as InMemoryMcpServerRepository from "../../repositories/mcp-server/in-memory-mcp-server.repository";
import * as InMemoryProviderRepository from "../../repositories/provider/in-memory-provider.repository";
import * as InMemoryTranscriptRepository from "../../repositories/transcript/in-memory-transcript.repository";
import { createDojoController } from "./create-dojo.controller";

const KICKOFF = {
  text: "Today is 2026-12-20. This is the learner's first session, so there are no earlier lessons.\nThe learner wants to learn: Rust para firmware",
};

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
        const { dojos, sessions, root, mcpConnections } = yield* sideEffects();
        const id = DojoId.make((response.body as DojoDto).id);
        const liveSession = Option.getOrThrow(dojos[0]?.liveSession ?? Option.none());
        const token = mcpConnections[0]?.token ?? "";
        expect(response).toEqual({
          status: 201,
          body: {
            id,
            name: "Rust para firmware",
            phase: "planning",
            turn: "tutor",
            model: null,
            effort: null,
            missionSaved: false,
          },
        });
        expect({ dojos, sessions, mcpConnections }).toEqual({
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
              missionSaved: false,
              proposal: Option.none(),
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
                mcp: { url: "http://127.0.0.1:4100/mcp", token },
                validateWrite: expect.any(Function),
              },
              received: [KICKOFF],
              sends: [[KICKOFF]],
              changes: [],
              interrupted: false,
              closed: false,
            },
          ],
          mcpConnections: [{ dojoId: id, token: expect.stringMatching(/^[0-9a-f]{64}$/) }],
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
                InMemoryLearningRecordRepository.layer,
                InMemoryMissionRepository.layer,
                InMemoryMcpServerRepository.layer,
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
                InMemoryLearningRecordRepository.layer,
                InMemoryMissionRepository.layer,
                InMemoryMcpServerRepository.layer,
              ),
            ),
          ),
        ),
      ),
    );
  });
});

describe("createDojoController's session", () => {
  describe("given the tutor writes one of the Dojo's files", () => {
    it.effect.each([
      ["MISSION.md", "mission"],
      ["RESOURCES.md", "resources"],
      ["learning-records/0001-c.md", "learning-records"],
      ["reference/ownership.md", "references"],
    ])("should tell the client that %s changed, as %s", ([file, changed]) =>
      Effect.gen(function* () {
        // Given
        const { id, folder } = yield* createWithSession();

        // When
        yield* emit([
          { _tag: "FileWritten", path: join(folder, file!) },
          { _tag: "TurnEnded", reason: "completed" },
        ]);

        // Then
        expect(yield* InMemoryClientEventRepository.awaitPublished(3)).toEqual([
          { topic: "dojo", event: { _tag: "SessionStarted", dojoId: id, seq: 1 } },
          { topic: "dojo", event: { _tag: "DojoFileChanged", dojoId: id, seq: 1, file: changed } },
          { topic: "dojo", event: { _tag: "TurnChanged", dojoId: id, seq: 2, turn: "learner" } },
        ]);
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given the tutor writes a mission", () => {
    it.effect.each([
      ["meets its contract", MISSION, true],
      ["breaks its contract", MISSION_WITHOUT_CONSTRAINTS, false],
    ] as const)(
      "that %s, should store whether it was saved before telling the client",
      ([, text, saved]) =>
        Effect.gen(function* () {
          // Given
          const { id, folder } = yield* createWithSession();
          const missions = yield* InMemoryMissionRepository.InMemoryMissionStore;
          yield* Ref.set(missions.missions, new Map([[id, new Mission({ text })]]));

          // When
          yield* emit([
            { _tag: "FileWritten", path: join(folder, "MISSION.md") },
            { _tag: "TurnEnded", reason: "completed" },
          ]);
          yield* InMemoryClientEventRepository.awaitPublished(2);

          // Then
          const { dojos } = yield* sideEffects();
          expect(dojos.map((dojo) => dojo.missionSaved)).toEqual([saved]);
        }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given the tutor's turn fails, which closes its session", () => {
    it.effect(
      "should forget its token, and give the session Try again opens a token of its own",
      () =>
        Effect.gen(function* () {
          // Given
          const { id } = yield* createWithSession();
          const failed = (yield* sideEffects()).mcpConnections;
          yield* emit([
            {
              _tag: "TurnEnded",
              reason: "failed",
              kind: "connection",
              message: "Lost connection",
              retryAt: Option.none(),
            },
          ]);
          yield* InMemoryClientEventRepository.awaitPublished(3);

          // When
          yield* SessionSupervisor.SessionSupervisor.use((supervisor) => supervisor.retry(id));

          // Then
          const { sessions, mcpConnections } = yield* sideEffects();
          expect({
            connections: mcpConnections,
            sessionTokens: sessions.map(({ spec }) => spec.mcp.token),
          }).toEqual({
            connections: [{ dojoId: id, token: sessions[1]?.spec.mcp.token }],
            sessionTokens: [failed[0]?.token, expect.not.stringMatching(failed[0]?.token ?? "")],
          });
        }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given the tutor writes a file no view shows", () => {
    it.effect("should tell the client nothing about it", () =>
      Effect.gen(function* () {
        // Given
        const { id, folder } = yield* createWithSession();

        // When
        yield* emit([
          { _tag: "FileWritten", path: join(folder, "NOTES.md") },
          { _tag: "TurnEnded", reason: "completed" },
        ]);

        // Then
        expect(yield* InMemoryClientEventRepository.awaitPublished(2)).toEqual([
          { topic: "dojo", event: { _tag: "SessionStarted", dojoId: id, seq: 1 } },
          { topic: "dojo", event: { _tag: "TurnChanged", dojoId: id, seq: 2, turn: "learner" } },
        ]);
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a MISSION.md written without its Constraints heading", () => {
    it.effect("should give the tutor its issue with the file and line", () =>
      Effect.gen(function* () {
        // Given
        const { folder, validateWrite } = yield* createWithSession();

        // When
        const issues = yield* validateWrite(
          join(folder, "MISSION.md"),
          MISSION_WITHOUT_CONSTRAINTS,
        );

        // Then
        expect(issues).toEqual([
          'MISSION.md line 7: MISSION.md needs a "## Constraints" section after "## Success looks like".',
        ]);
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a MISSION.md that meets its contract", () => {
    it.effect("should give the tutor no issue", () =>
      Effect.gen(function* () {
        // Given
        const { folder, validateWrite } = yield* createWithSession();

        // When
        const issues = yield* validateWrite(join(folder, "MISSION.md"), MISSION);

        // Then
        expect(issues).toEqual([]);
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a learning record that supersedes one the Dojo doesn't have", () => {
    it.effect("should give the tutor its issue with the file and line", () =>
      Effect.gen(function* () {
        // Given
        const { id, folder, validateWrite } = yield* createWithSession();
        const records = yield* InMemoryLearningRecordRepository.InMemoryLearningRecordStore;
        yield* Ref.set(
          records.records,
          new Map([
            [
              id,
              [1, 2, 3, 4, 5, 6].map(
                (number) =>
                  new LearningRecord({ number, fileName: `000${number}-x.md`, text: "# X\n" }),
              ),
            ],
          ]),
        );

        // When
        const issues = yield* validateWrite(
          join(folder, "learning-records", "0007-asignar-un-string.md"),
          "---\nkind: corrected\nlesson: 2\nsupersedes: 9\n---\n# Asignar un String no lo copia\nLo explicó.\n",
        );

        // Then
        expect(issues).toEqual([
          "learning-records/0007-asignar-un-string.md line 4: supersedes: 9 names no earlier learning record.",
        ]);
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a file with no contract", () => {
    it.effect("should give the tutor no issue", () =>
      Effect.gen(function* () {
        // Given
        const { folder, validateWrite } = yield* createWithSession();

        // When
        const issues = yield* validateWrite(join(folder, "NOTES.md"), "anything");

        // Then
        expect(issues).toEqual([]);
      }).pipe(Effect.provide(fakes())),
    );
  });
});

const MISSION = [
  "# Rust para firmware en ESP32",
  "Quiero llevar mi firmware de C a Rust.",
  "## Success looks like",
  "- Un blinky.",
  "- Un sensor por I2C.",
  "## Constraints",
  "- 5 horas por semana.",
  "## Out of scope",
  "- Bluetooth.",
  "",
].join("\n");

const MISSION_WITHOUT_CONSTRAINTS = MISSION.replace("## Constraints\n", "");

// A Dojo whose first session started, with the folder its tutor writes in.
const createWithSession = Effect.fn(function* () {
  yield* connect(new Connection({ inUse: Option.some("claude-code"), apiKey: Option.none() }));
  const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
  yield* provider.script([{ _tag: "SessionStarted", nativeId: SessionNativeId.make("n1") }]);
  const response = yield* createDojoController({ topic: "Rust para firmware" });
  const id = DojoId.make((response.body as DojoDto).id);
  const { root, sessions } = yield* sideEffects();
  return { id, folder: join(root, id), validateWrite: sessions[0]!.spec.validateWrite };
});

const emit = Effect.fn(function* (events: ReadonlyArray<ProviderEvent>) {
  const provider = yield* InMemoryProviderRepository.InMemoryProviderStore;
  yield* provider.emit(events);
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
  const mcp = yield* InMemoryMcpServerRepository.InMemoryMcpServerStore;
  return {
    dojos: yield* Ref.get(dojos.dojos),
    sessions: yield* provider.sessions,
    root: dojos.root,
    mcpConnections: yield* Ref.get(mcp.connections),
  };
});
