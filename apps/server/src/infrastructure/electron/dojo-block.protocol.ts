import { DojoId, LessonNumber } from "@dojo/api-schema";
import { Effect, type ManagedRuntime, Option, Schema } from "effect";
import type { CustomScheme, Protocol } from "electron";
import type { SessionSupervisor } from "../../application/supervisors/session/session.supervisor";
import {
  type BlockHtml,
  getBlockHtml,
} from "../../application/use-cases/lesson/get-block-html.use-case";
import type { LessonFileRepository } from "../../domain/repositories/lesson-file.repository";
import type { LessonProgressRepository } from "../../domain/repositories/lesson-progress.repository";
import { BlockId } from "../../domain/value-objects/block-id.vo";
import { BLOCK_BRIDGE_SCRIPT, blockStartScript } from "./block-bridge.script";
import { BLOCK_THEME_CSS } from "./block-theme.css";

const SCHEME = "dojo-block";

/**
 * `secure` lets a block load from https CDNs without mixed content; `standard` gives each URL a
 * host, the Dojo's id. Electron takes it only before the app is ready.
 */
export const DOJO_BLOCK_SCHEME: CustomScheme = {
  scheme: SCHEME,
  privileges: { standard: true, secure: true },
};

/**
 * The block's own CSP, apart from the app's: its scripts and the CDNs they load would break the
 * app's, and loosening that one would expose the renderer, which holds the bridge to main.
 */
const BLOCK_CSP =
  "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' https:; style-src 'unsafe-inline' https:; img-src https: data: blob:; font-src https: data:; connect-src https:";

/** Serves `dojo-block://<dojoId>/<lesson>/<blockId>`, each `custom` block's page. */
export const registerDojoBlockProtocol = (
  protocol: Pick<Protocol, "handle">,
  runtime: ManagedRuntime.ManagedRuntime<
    LessonFileRepository | LessonProgressRepository | SessionSupervisor,
    never
  >,
): void => {
  protocol.handle(SCHEME, (request) => runtime.runPromise(handleDojoBlock(request)));
};

/** A block's page under its CSP, or 404 for any URL that names no block whole. */
export const handleDojoBlock = (request: {
  readonly url: string;
}): Effect.Effect<
  Response,
  never,
  LessonFileRepository | LessonProgressRepository | SessionSupervisor
> =>
  Option.match(blockAt(request.url), {
    onNone: () => Effect.succeed(notFound()),
    onSome: (block) =>
      getBlockHtml(block).pipe(
        Effect.map(Option.match({ onNone: notFound, onSome: page })),
        Effect.catchTag("InfrastructureException", (error) =>
          Effect.logError("Serving a custom block failed", error.cause).pipe(
            Effect.as(new Response(null, { status: 500 })),
          ),
        ),
      ),
  });

// The block id never reaches a path, and its pattern leaves no room for one.
function blockAt(url: string) {
  const parsed = URL.parse(url);
  if (parsed === null) return Option.none();
  const [, lesson = "", blockId = "", ...rest] = parsed.pathname.split("/");
  if (rest.length > 0 || !/^\d+$/.test(lesson)) return Option.none();
  return Option.all({
    dojoId: decodeDojoId(parsed.hostname),
    number: decodeLessonNumber(Number(lesson)),
    blockId: decodeBlockId(blockId),
  });
}

const decodeDojoId = Schema.decodeUnknownOption(DojoId);
const decodeLessonNumber = Schema.decodeUnknownOption(LessonNumber);
const decodeBlockId = Schema.decodeUnknownOption(BlockId);

// The block's scripts read what it starts with as they run, before the lesson's init can arrive.
function page({ html, ...start }: BlockHtml): Response {
  const body = `<!doctype html><html><head><meta charset="utf-8"><style>${BLOCK_THEME_CSS}</style>${blockStartScript(start)}<script>${BLOCK_BRIDGE_SCRIPT}</script></head><body>${html}</body></html>`;
  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": BLOCK_CSP,
    },
  });
}

function notFound(): Response {
  return new Response(null, { status: 404 });
}
