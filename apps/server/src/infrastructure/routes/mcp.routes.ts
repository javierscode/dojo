import { randomBytes } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import {
  CallToolRequestSchema,
  type CallToolResult,
  ListToolsRequestSchema,
  type Tool,
} from "@modelcontextprotocol/sdk/types.js";
import * as Api from "@dojo/api-schema";
import type { DojoId } from "@dojo/api-schema";
import { Context, Effect, Layer, Schema } from "effect";
import { InfrastructureException } from "@/domain/exceptions/infrastructure.exception";
import type { ClientEventRepository } from "@/domain/repositories/client-event.repository";
import type { DojoRepository } from "@/domain/repositories/dojo.repository";
import type { LessonFileRepository } from "@/domain/repositories/lesson-file.repository";
import type { LessonProgressRepository } from "@/domain/repositories/lesson-progress.repository";
import type { ReferenceRepository } from "@/domain/repositories/reference.repository";
import type { ResourcesRepository } from "@/domain/repositories/resources.repository";
import { McpServerRepository } from "@/domain/repositories/mcp-server.repository";
import { giveFeedbackController } from "@/infrastructure/controllers/lesson/give-feedback.controller";
import { proposeLessonController } from "@/infrastructure/controllers/lesson/propose-lesson.controller";
import { publishLessonController } from "@/infrastructure/controllers/lesson/publish-lesson.controller";

/** What a tool answers the agent: text it can act on, flagged when the call failed. */
export interface McpToolResult {
  readonly text: string;
  readonly isError: boolean;
}

/** An app tool: `input` is its request DTO, which the agent sees as the tool's JSON Schema. */
export interface McpTool<R> {
  readonly name: string;
  readonly description: string;
  readonly input: Schema.Constraint;
  /** Takes the raw arguments, which the controller decodes, and the Dojo of the caller's token. */
  readonly handler: (input: unknown, dojoId: DojoId) => Effect.Effect<McpToolResult, never, R>;
}

/** The app tools the MCP server offers every session. */
export class McpToolRegistry extends Context.Service<
  McpToolRegistry,
  {
    /** Runs the tool's handler with the services in context where it is registered. */
    readonly register: <R>(tool: McpTool<R>) => Effect.Effect<void, never, R>;
  }
>()("server/infrastructure/routes/McpToolRegistry") {}

interface Registered {
  readonly definition: Tool;
  readonly handler: (input: unknown, dojoId: DojoId) => Effect.Effect<McpToolResult>;
}

/**
 * The app's MCP server, on a random port of 127.0.0.1 at `/mcp`, from the runtime's start to its
 * end. Each request is answered on its own, statelessly, and reaches only the Dojo its bearer
 * token names.
 */
export const layer = Layer.effectContext(
  Effect.gen(function* () {
    const tools = new Map<string, Registered>();
    const dojoOfToken = new Map<string, DojoId>();
    const run = Effect.runPromiseWith(yield* Effect.context<never>());

    const answer = async (request: IncomingMessage, response: ServerResponse) => {
      if (new URL(request.url ?? "/", "http://127.0.0.1").pathname !== "/mcp")
        return void response.writeHead(404).end();
      const token = /^Bearer (\S+)$/i.exec(request.headers.authorization ?? "")?.[1];
      const dojoId = token === undefined ? undefined : dojoOfToken.get(token);
      if (dojoId === undefined)
        return void response.writeHead(401, { "WWW-Authenticate": "Bearer" }).end();
      // Stateless, with no session id: there is no stream for the server to push on, nor a
      // session to end.
      if (request.method !== "POST") return void response.writeHead(405, { Allow: "POST" }).end();
      const server = serverFor(dojoId, tools, run);
      const transport = new StreamableHTTPServerTransport({ enableJsonResponse: true });
      response.on("close", () => {
        void transport.close();
        void server.close();
      });
      await server.connect(transport);
      await transport.handleRequest(request, response);
    };

    const http = yield* Effect.acquireRelease(
      Effect.tryPromise({
        try: () =>
          new Promise<ReturnType<typeof createServer>>((resolve, reject) => {
            const server = createServer((request, response) => {
              answer(request, response).catch((cause: unknown) => {
                void run(Effect.logError("An MCP request failed", cause));
                if (!response.headersSent) response.writeHead(500);
                response.end();
              });
            });
            server.once("error", reject);
            server.listen(0, "127.0.0.1", () => resolve(server));
          }),
        catch: (cause) => new InfrastructureException({ cause }),
      }),
      (server) =>
        Effect.callback<void>((resume) => {
          server.closeAllConnections();
          server.close(() => resume(Effect.void));
        }),
    );
    const url = `http://127.0.0.1:${(http.address() as AddressInfo).port}/mcp`;

    return Context.make(
      McpServerRepository,
      McpServerRepository.of({
        connect: (dojoId) =>
          Effect.acquireRelease(
            Effect.sync(() => {
              const token = randomBytes(32).toString("hex");
              dojoOfToken.set(token, dojoId);
              return token;
            }),
            (token) => Effect.sync(() => dojoOfToken.delete(token)),
          ).pipe(Effect.map((token) => ({ url, token }))),
      }),
    ).pipe(
      Context.add(
        McpToolRegistry,
        McpToolRegistry.of({
          register: <R>(tool: McpTool<R>) =>
            Effect.map(Effect.context<R>(), (context) => {
              tools.set(tool.name, {
                definition: {
                  name: tool.name,
                  description: tool.description,
                  inputSchema: inputSchemaOf(tool.input),
                },
                handler: (input, dojoId) =>
                  tool.handler(input, dojoId).pipe(Effect.provideContext(context)),
              });
            }),
        }),
      ),
    );
  }),
);

/** Registers the app tools of this plan. */
export const tools = Layer.effectDiscard(
  McpToolRegistry.use((registry) =>
    Effect.all([
      registry.register<DojoRepository | LessonProgressRepository | ClientEventRepository>({
        name: "propose_lesson",
        description:
          "Propose the session's lesson, before writing it. The learner sees it as the lesson being agreed; agree it in the chat, then write the lesson and call publish_lesson. Calling again replaces the proposal.",
        input: Api.ProposeLessonRequestDto,
        handler: proposeLessonController,
      }),
      registry.register<
        | DojoRepository
        | LessonFileRepository
        | LessonProgressRepository
        | ResourcesRepository
        | ReferenceRepository
        | ClientEventRepository
      >({
        name: "publish_lesson",
        description:
          "Publish the lesson file you wrote, once the learner agreed the proposal. The app checks it against every rule and answers each issue by line: fix the file and call again. A session publishes one lesson, and may publish it again until the learner finishes it.",
        input: Api.PublishLessonRequestDto,
        handler: publishLessonController,
      }),
      registry.register<
        | DojoRepository
        | LessonFileRepository
        | LessonProgressRepository
        | ReferenceRepository
        | ClientEventRepository
      >({
        name: "give_feedback",
        description:
          "Give your feedback on the lesson the learner finished: a verdict and a comment for each block they answered, which the learner reads under that block. Blocks they left blank need none. Then sum it up in the chat and update the learning records. Calling again replaces the feedback.",
        input: Api.GiveFeedbackRequestDto,
        handler: giveFeedbackController,
      }),
    ]),
  ),
);

function serverFor(
  dojoId: DojoId,
  tools: ReadonlyMap<string, Registered>,
  run: <A>(effect: Effect.Effect<A>) => Promise<A>,
): Server {
  const server = new Server({ name: "dojo", version: "0.1.0" }, { capabilities: { tools: {} } });
  server.setRequestHandler(ListToolsRequestSchema, () => ({
    tools: [...tools.values()].map((tool) => tool.definition),
  }));
  server.setRequestHandler(CallToolRequestSchema, async (request): Promise<CallToolResult> => {
    const tool = tools.get(request.params.name);
    const result =
      tool === undefined
        ? { text: `The app has no tool named ${request.params.name}.`, isError: true }
        : await run(tool.handler(request.params.arguments ?? {}, dojoId));
    return {
      content: [{ type: "text", text: result.text }],
      ...(result.isError ? { isError: true } : {}),
    };
  });
  return server;
}

function inputSchemaOf(input: Schema.Constraint): Tool["inputSchema"] {
  const document = Schema.toJsonSchemaDocument(input);
  return {
    ...(document.schema as Tool["inputSchema"]),
    ...(Object.keys(document.definitions).length > 0 ? { $defs: document.definitions } : {}),
  };
}
