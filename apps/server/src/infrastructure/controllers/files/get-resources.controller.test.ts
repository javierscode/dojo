import { DojoId } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Effect, Layer, Ref } from "effect";
import * as DojoMother from "@/domain/entities/dojo.mother";
import { Resources } from "@/domain/entities/resources.entity";
import * as InMemoryDojoRepository from "@/infrastructure/repositories/dojo/in-memory-dojo.repository";
import * as InMemoryResourcesRepository from "@/infrastructure/repositories/files/in-memory-resources.repository";
import { getResourcesController } from "./get-resources.controller";

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

const RESOURCES = [
  "# Resources",
  "## To learn from",
  "- [The Rust Book, ch. 4–10](https://doc.rust-lang.org/book/) (primary): why it is here and how to use it.",
  "## People to ask",
  "- [Rust Embedded on Matrix](https://matrix.to/#/#rust-embedded:matrix.org): …",
  "## Still missing",
  "A paragraph on what the tutor couldn't find yet.",
  "",
].join("\n");

describe("getResourcesController", () => {
  describe("given resources that meet their contract", () => {
    it.effect("should read their groups", () =>
      Effect.gen(function* () {
        // Given
        yield* seed({ resources: RESOURCES });

        // When
        const response = yield* getResourcesController({ dojoId: RUST });

        // Then
        expect(response).toEqual({
          status: 200,
          body: {
            kind: "valid",
            toLearnFrom: [
              {
                title: "The Rust Book, ch. 4–10",
                url: "https://doc.rust-lang.org/book/",
                primary: true,
                note: "why it is here and how to use it.",
              },
            ],
            peopleToAsk: [
              {
                title: "Rust Embedded on Matrix",
                url: "https://matrix.to/#/#rust-embedded:matrix.org",
                primary: false,
                note: "…",
              },
            ],
            peopleToAskNote: "",
            stillMissing: "A paragraph on what the tutor couldn't find yet.",
          },
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given People to ask that says why there is no one", () => {
    it.effect("should read what it says as its note", () =>
      Effect.gen(function* () {
        // Given
        yield* seed({
          resources: RESOURCES.replace(
            "- [Rust Embedded on Matrix](https://matrix.to/#/#rust-embedded:matrix.org): …",
            "You'd rather work **alone** for now.",
          ),
        });

        // When
        const response = yield* getResourcesController({ dojoId: RUST });

        // Then
        expect(response).toEqual({
          status: 200,
          body: {
            kind: "valid",
            toLearnFrom: [
              {
                title: "The Rust Book, ch. 4–10",
                url: "https://doc.rust-lang.org/book/",
                primary: true,
                note: "why it is here and how to use it.",
              },
            ],
            peopleToAsk: [],
            peopleToAskNote: "You'd rather work **alone** for now.",
            stillMissing: "A paragraph on what the tutor couldn't find yet.",
          },
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given resources that break their contract", () => {
    it.effect("should read them as the tutor wrote them", () =>
      Effect.gen(function* () {
        // Given
        yield* seed({ resources: "# Resources\nSome links" });

        // When
        const response = yield* getResourcesController({ dojoId: RUST });

        // Then
        expect(response).toEqual({
          status: 200,
          body: { kind: "raw", markdown: "# Resources\nSome links" },
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a Dojo with no resources yet", () => {
    it.effect("should read them as missing", () =>
      Effect.gen(function* () {
        // Given
        yield* seed({});

        // When
        const response = yield* getResourcesController({ dojoId: RUST });

        // Then
        expect(response).toEqual({ status: 200, body: { kind: "missing" } });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given an unknown Dojo", () => {
    it.effect("should fail to read them", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = "9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d";

        // When
        const response = yield* getResourcesController({ dojoId });

        // Then
        expect(response).toEqual({ status: 404, body: { _tag: "DojoNotFound" } });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a Dojo id that is not one", () => {
    it.effect("should fail to read them", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = "../rust";

        // When
        const response = yield* getResourcesController({ dojoId });

        // Then
        expect(response).toEqual({ status: 400, body: { _tag: "InvalidRequest" } });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given the resources cannot be read", () => {
    it.effect("should fail to read them", () =>
      Effect.gen(function* () {
        // Given
        yield* seedDojo();

        // When
        const response = yield* getResourcesController({ dojoId: RUST });

        // Then
        expect(response).toEqual({ status: 500, body: { _tag: "InternalError" } });
      }).pipe(
        Effect.provide(
          Layer.mergeAll(InMemoryDojoRepository.layer, InMemoryResourcesRepository.layerFailing),
        ),
      ),
    );
  });
});

function fakes() {
  return Layer.mergeAll(InMemoryDojoRepository.layer, InMemoryResourcesRepository.layer);
}

const seedDojo = Effect.fn(function* () {
  const dojos = yield* InMemoryDojoRepository.InMemoryDojoStore;
  yield* Ref.set(dojos.dojos, [DojoMother.create({ id: RUST })]);
});

const seed = Effect.fn(function* ({ resources }: { resources?: string }) {
  yield* seedDojo();
  if (resources === undefined) return;
  const store = yield* InMemoryResourcesRepository.InMemoryResourcesStore;
  yield* Ref.set(store.resources, new Map([[RUST, new Resources({ text: resources })]]));
});
