import { DojoId } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Effect, Layer, Ref } from "effect";
import * as DojoMother from "@/domain/entities/dojo.mother";
import { Reference } from "@/domain/entities/reference.entity";
import * as InMemoryDojoRepository from "@/infrastructure/repositories/dojo/in-memory-dojo.repository";
import * as InMemoryReferenceRepository from "@/infrastructure/repositories/files/in-memory-reference.repository";
import { getReferenceController } from "./get-reference.controller";

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

const OWNERSHIP = "# Ownership cheat sheet\nSee [borrowing](../reference/borrowing.md).\n";

describe("getReferenceController", () => {
  describe("given a reference that meets its contract", () => {
    it.effect("should read its title and the Markdown after it", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([new Reference({ slug: "ownership", text: OWNERSHIP })]);

        // When
        const response = yield* getReferenceController({ dojoId: RUST, slug: "ownership" });

        // Then
        expect(response).toEqual({
          status: 200,
          body: {
            kind: "valid",
            slug: "ownership",
            title: "Ownership cheat sheet",
            markdown: "See [borrowing](../reference/borrowing.md).",
          },
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a reference that breaks its contract", () => {
    it.effect("should read it as the tutor wrote it", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([new Reference({ slug: "glossary", text: "Some terms." })]);

        // When
        const response = yield* getReferenceController({ dojoId: RUST, slug: "glossary" });

        // Then
        expect(response).toEqual({
          status: 200,
          body: { kind: "raw", slug: "glossary", markdown: "Some terms." },
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a slug no reference has", () => {
    it.effect("should read it as missing", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([new Reference({ slug: "ownership", text: OWNERSHIP })]);

        // When
        const response = yield* getReferenceController({ dojoId: RUST, slug: "borrowing" });

        // Then
        expect(response).toEqual({ status: 200, body: { kind: "missing" } });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a slug that could name another file", () => {
    it.effect.each(["../MISSION", "Ownership", ""])("should fail to read %s", (slug) =>
      Effect.gen(function* () {
        // Given
        yield* seed([new Reference({ slug: "ownership", text: OWNERSHIP })]);

        // When
        const response = yield* getReferenceController({ dojoId: RUST, slug });

        // Then
        expect(response).toEqual({ status: 400, body: { _tag: "InvalidRequest" } });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given an unknown Dojo", () => {
    it.effect("should fail to read it", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = "9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d";

        // When
        const response = yield* getReferenceController({ dojoId, slug: "ownership" });

        // Then
        expect(response).toEqual({ status: 404, body: { _tag: "DojoNotFound" } });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given the reference cannot be read", () => {
    it.effect("should fail to read it", () =>
      Effect.gen(function* () {
        // Given
        yield* seedDojo();

        // When
        const response = yield* getReferenceController({ dojoId: RUST, slug: "ownership" });

        // Then
        expect(response).toEqual({ status: 500, body: { _tag: "InternalError" } });
      }).pipe(
        Effect.provide(
          Layer.mergeAll(InMemoryDojoRepository.layer, InMemoryReferenceRepository.layerFailing),
        ),
      ),
    );
  });
});

function fakes() {
  return Layer.mergeAll(InMemoryDojoRepository.layer, InMemoryReferenceRepository.layer);
}

const seedDojo = Effect.fn(function* () {
  const dojos = yield* InMemoryDojoRepository.InMemoryDojoStore;
  yield* Ref.set(dojos.dojos, [DojoMother.create({ id: RUST })]);
});

const seed = Effect.fn(function* (references: ReadonlyArray<Reference>) {
  yield* seedDojo();
  const store = yield* InMemoryReferenceRepository.InMemoryReferenceStore;
  yield* Ref.set(store.references, new Map([[RUST, references]]));
});
