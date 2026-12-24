import type * as Api from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { ExternalLinkRepository } from "@/domain/repositories/external-link.repository";
import type { Invoke } from "@/infrastructure/ipc-transport";
import { externalLinkRepositoryConformance } from "./external-link.repository.conformance";
import { layer } from "./ipc-external-link.repository";

externalLinkRepositoryConformance(() => layer(stubMain([])));

describe("IpcExternalLinkRepository", () => {
  describe("given a web URL", () => {
    it.effect("should ask main to open it", () =>
      Effect.gen(function* () {
        // Given
        const opened: Array<string> = [];
        const links = yield* ExternalLinkRepository.pipe(Effect.provide(layer(stubMain(opened))));

        // When
        yield* links.open("https://doc.rust-lang.org/book/");

        // Then
        expect(opened).toEqual(["https://doc.rust-lang.org/book/"]);
      }),
    );
  });
});

// Main's side of the channel, which opens only web URLs.
function stubMain(opened: Array<string>): Invoke {
  return async (channel, body) => {
    if (channel !== "app.openExternal")
      return { status: 500, body: { _tag: "InternalError" } satisfies Api.InternalErrorDto };
    const { url } = body as { url: string };
    if (!/^https?:/.test(url))
      return { status: 400, body: { _tag: "InvalidRequest" } satisfies Api.InvalidRequestErrorDto };
    opened.push(url);
    return { status: 200, body: {} satisfies Api.OpenExternalResponseDto };
  };
}
