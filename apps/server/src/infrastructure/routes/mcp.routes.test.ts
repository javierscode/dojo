import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { DojoId, DojoTopic } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Effect, Exit, Layer, Option, Ref, Scope, SubscriptionRef } from "effect";
import type { Dojo } from "../../domain/entities/dojo.entity";
import * as DojoMother from "../../domain/entities/dojo.mother";
import * as LessonProposalMother from "../../domain/entities/lesson-proposal.mother";
import { McpServerRepository } from "../../domain/repositories/mcp-server.repository";
import * as InMemoryClientEventRepository from "../repositories/client-event/in-memory-client-event.repository";
import * as InMemoryDojoRepository from "../repositories/dojo/in-memory-dojo.repository";
import * as InMemoryLessonFileRepository from "../repositories/lesson/in-memory-lesson-file.repository";
import * as McpRoutes from "./mcp.routes";

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");
const BREAD = DojoId.make("9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d");

const OWNERSHIP = { title: "Ownership", objective: "Predict moves", duration: 15 };

describe("mcpRoutes", () => {
  describe("given a session's token", () => {
    it.effect("should list propose_lesson with the schema of its input", () =>
      Effect.gen(function* () {
        // Given
        const client = yield* clientOf(yield* connect(RUST));

        // When
        const { tools } = yield* Effect.promise(() => client.listTools());

        // Then
        expect(
          tools.map((tool) => ({
            name: tool.name,
            type: tool.inputSchema.type,
            required: tool.inputSchema.required,
            duration: typeOf(tool.inputSchema.properties?.["duration"]),
            warmup: typeOf(tool.inputSchema.properties?.["warmup"]),
          })),
        ).toEqual([
          {
            name: "propose_lesson",
            type: "object",
            required: ["title", "objective", "duration"],
            duration: "integer",
            warmup: "string",
          },
        ]);
      }).pipe(Effect.scoped, Effect.provide(fakes())),
    );

    it.effect("should save a proposal in its own Dojo only, and tell the client", () =>
      Effect.gen(function* () {
        // Given
        const client = yield* clientOf(yield* connect(RUST));

        // When
        const result = yield* Effect.promise(() =>
          client.callTool({ name: "propose_lesson", arguments: OWNERSHIP }),
        );

        // Then
        expect(result).toEqual({
          content: [
            {
              type: "text",
              text: "Proposal saved. Agree it with the learner in the chat, then write the lesson and call publish_lesson.",
            },
          ],
        });
        expect(yield* sideEffects()).toEqual({
          dojos: [
            DojoMother.create({ id: RUST, proposal: Option.some(LessonProposalMother.create()) }),
            bread(),
          ],
          published: [
            { topic: "dojo", event: { _tag: "LessonProposed", dojoId: RUST, number: 1 } },
          ],
        });
      }).pipe(Effect.scoped, Effect.provide(fakes())),
    );

    it.effect("should reach the other Dojo with the other session's token", () =>
      Effect.gen(function* () {
        // Given
        yield* connect(RUST);
        const client = yield* clientOf(yield* connect(BREAD));

        // When
        yield* Effect.promise(() =>
          client.callTool({ name: "propose_lesson", arguments: OWNERSHIP }),
        );

        // Then
        expect((yield* sideEffects()).dojos).toEqual([
          DojoMother.create({ id: RUST }),
          bread({ proposal: Option.some(LessonProposalMother.create()) }),
        ]);
      }).pipe(Effect.scoped, Effect.provide(fakes())),
    );

    it.effect("should answer an input the tool rejects as an error", () =>
      Effect.gen(function* () {
        // Given
        const client = yield* clientOf(yield* connect(RUST));

        // When
        const result = yield* Effect.promise(() =>
          client.callTool({
            name: "propose_lesson",
            arguments: { title: "", objective: "x", duration: 15 },
          }),
        );

        // Then
        expect(result).toEqual({
          content: [
            {
              type: "text",
              text: "propose_lesson's input is invalid. Fix it and call it again.\ntitle: Expected a value with a length of at least 1",
            },
          ],
          isError: true,
        });
      }).pipe(Effect.scoped, Effect.provide(fakes())),
    );
  });

  describe("given a request without a known token", () => {
    it.effect.each([
      ["no Authorization header", {}],
      ["an unknown token", { Authorization: "Bearer nope" }],
    ] as const)("with %s, should refuse it as unauthorized", ([, headers]) =>
      Effect.gen(function* () {
        // Given
        const { url } = yield* connect(RUST);

        // When
        const status = yield* initializeStatus(url, headers);

        // Then
        expect(status).toEqual(401);
      }).pipe(Effect.scoped, Effect.provide(fakes())),
    );
  });

  describe("given a token whose session closed", () => {
    it.effect("should refuse it as unauthorized", () =>
      Effect.gen(function* () {
        // Given
        const session = yield* Scope.make();
        const { url, token } = yield* connect(RUST).pipe(Scope.provide(session));
        yield* Scope.close(session, Exit.void);

        // When
        const status = yield* initializeStatus(url, { Authorization: `Bearer ${token}` });

        // Then
        expect(status).toEqual(401);
      }).pipe(Effect.scoped, Effect.provide(fakes())),
    );
  });
});

function typeOf(property: unknown): unknown {
  return typeof property === "object" && property !== null && "type" in property
    ? property.type
    : undefined;
}

function bread(overrides: Partial<ConstructorParameters<typeof Dojo>[0]> = {}) {
  return DojoMother.create({ id: BREAD, topic: DojoTopic.make("pan de masa madre"), ...overrides });
}

function fakes() {
  const seeded = Layer.effectDiscard(
    InMemoryDojoRepository.InMemoryDojoStore.use((store) =>
      Ref.set(store.dojos, [DojoMother.create({ id: RUST }), bread()]),
    ),
  ).pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        InMemoryDojoRepository.layer,
        InMemoryLessonFileRepository.layer,
        InMemoryClientEventRepository.layer,
      ),
    ),
  );
  return McpRoutes.tools.pipe(Layer.provideMerge(McpRoutes.layer), Layer.provideMerge(seeded));
}

const connect = (dojoId: DojoId) => McpServerRepository.use((server) => server.connect(dojoId));

const clientOf = (connection: { url: string; token: string }) =>
  Effect.acquireRelease(
    Effect.promise(async () => {
      const client = new Client({ name: "dojo-test", version: "0.0.0" });
      await client.connect(
        new StreamableHTTPClientTransport(new URL(connection.url), {
          requestInit: { headers: { Authorization: `Bearer ${connection.token}` } },
        }),
      );
      return client;
    }),
    (client) => Effect.promise(() => client.close()),
  );

const initializeStatus = (url: string, headers: Readonly<Record<string, string>>) =>
  Effect.promise(async () => {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        ...headers,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-06-18",
          capabilities: {},
          clientInfo: { name: "dojo-test", version: "0.0.0" },
        },
      }),
    });
    await response.body?.cancel();
    return response.status;
  });

const sideEffects = Effect.fn(function* () {
  const dojos = yield* InMemoryDojoRepository.InMemoryDojoStore;
  const events = yield* InMemoryClientEventRepository.InMemoryClientEventStore;
  return {
    dojos: yield* Ref.get(dojos.dojos),
    published: yield* SubscriptionRef.get(events.published),
  };
});
