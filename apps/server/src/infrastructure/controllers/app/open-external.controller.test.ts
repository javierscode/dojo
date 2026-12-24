import { describe, expect, it } from "@effect/vitest";
import { Effect, Ref } from "effect";
import * as InMemoryExternalLinkRepository from "@/infrastructure/repositories/external-link/in-memory-external-link.repository";
import { openExternalController } from "./open-external.controller";

describe("openExternalController", () => {
  describe("given a valid request", () => {
    it.effect("should open it in the system browser", () =>
      Effect.gen(function* () {
        // Given
        const url = "https://doc.rust-lang.org/book/";

        // When
        const response = yield* openExternalController({ url });

        // Then
        expect(response).toEqual({ status: 200, body: {} });
        expect(yield* opened()).toEqual(["https://doc.rust-lang.org/book/"]);
      }).pipe(Effect.provide(InMemoryExternalLinkRepository.layer)),
    );
  });

  describe("given a URL that is not a web page", () => {
    it.effect("should fail to open it", () =>
      Effect.gen(function* () {
        // Given
        const url = "file:///etc/passwd";

        // When
        const response = yield* openExternalController({ url });

        // Then
        expect(response).toEqual({ status: 400, body: { _tag: "InvalidRequest" } });
        expect(yield* opened()).toEqual([]);
      }).pipe(Effect.provide(InMemoryExternalLinkRepository.layer)),
    );
  });

  describe("given the system browser cannot open it", () => {
    it.effect("should fail to open it", () =>
      Effect.gen(function* () {
        // Given
        const url = "https://doc.rust-lang.org/book/";

        // When
        const response = yield* openExternalController({ url });

        // Then
        expect(response).toEqual({ status: 500, body: { _tag: "InternalError" } });
      }).pipe(Effect.provide(InMemoryExternalLinkRepository.layerFailing)),
    );
  });
});

const opened = () =>
  InMemoryExternalLinkRepository.InMemoryExternalLinkStore.use((store) => Ref.get(store.opened));
