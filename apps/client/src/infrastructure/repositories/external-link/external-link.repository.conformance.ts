import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import type * as Layer from "effect/Layer";
import { ExternalLinkRepository } from "../../../domain/repositories/external-link.repository";

export const externalLinkRepositoryConformance = (
  given: () => Layer.Layer<ExternalLinkRepository>,
): void => {
  describe("ExternalLinkRepository", () => {
    describe("given a web URL", () => {
      it.effect("should open it", () =>
        Effect.gen(function* () {
          // Given
          const links = yield* ExternalLinkRepository;

          // When
          const exit = yield* Effect.exit(links.open("https://doc.rust-lang.org/book/"));

          // Then
          expect(exit._tag).toEqual("Success");
        }).pipe(Effect.provide(given())),
      );
    });

    describe("given a URL that is not a web page", () => {
      it.effect("should fail to open it", () =>
        Effect.gen(function* () {
          // Given
          const links = yield* ExternalLinkRepository;

          // When
          const error = yield* Effect.flip(links.open("file:///etc/passwd"));

          // Then
          expect(error._tag).toEqual("InfrastructureException");
        }).pipe(Effect.provide(given())),
      );
    });
  });
};
