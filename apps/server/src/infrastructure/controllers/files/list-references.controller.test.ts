import { DojoId } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Effect, Layer, Ref } from "effect";
import * as DojoMother from "@/domain/entities/dojo.mother";
import { Reference } from "@/domain/entities/reference.entity";
import * as InMemoryDojoRepository from "@/infrastructure/repositories/dojo/in-memory-dojo.repository";
import * as InMemoryReferenceRepository from "@/infrastructure/repositories/files/in-memory-reference.repository";
import { listReferencesController } from "./list-references.controller";

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

describe("listReferencesController", () => {
  describe("given references that meet their contract", () => {
    it.effect("should list each by its slug and title", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([
          new Reference({ slug: "ownership", text: "# Ownership cheat sheet\nAny Markdown." }),
          new Reference({ slug: "borrowing", text: "# Reglas de préstamo\nLas dos reglas." }),
        ]);

        // When
        const response = yield* listReferencesController({ dojoId: RUST });

        // Then
        expect(response).toEqual({
          status: 200,
          body: [
            { slug: "borrowing", title: "Reglas de préstamo" },
            { slug: "ownership", title: "Ownership cheat sheet" },
          ],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a reference that breaks its contract", () => {
    it.effect("should list it with no title", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([new Reference({ slug: "glossary", text: "Some terms." })]);

        // When
        const response = yield* listReferencesController({ dojoId: RUST });

        // Then
        expect(response).toEqual({ status: 200, body: [{ slug: "glossary", title: null }] });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a reference whose file name is not a slug", () => {
    it.effect("should leave it out, since it couldn't open", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([
          new Reference({ slug: "Ownership", text: "# Ownership\nAny Markdown." }),
          new Reference({ slug: "borrowing", text: "# Borrowing\nAny Markdown." }),
        ]);

        // When
        const response = yield* listReferencesController({ dojoId: RUST });

        // Then
        expect(response).toEqual({
          status: 200,
          body: [{ slug: "borrowing", title: "Borrowing" }],
        });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given an unknown Dojo", () => {
    it.effect("should fail to list them", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = "9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d";

        // When
        const response = yield* listReferencesController({ dojoId });

        // Then
        expect(response).toEqual({ status: 404, body: { _tag: "DojoNotFound" } });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a Dojo id that is not one", () => {
    it.effect("should fail to list them", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = "../rust";

        // When
        const response = yield* listReferencesController({ dojoId });

        // Then
        expect(response).toEqual({ status: 400, body: { _tag: "InvalidRequest" } });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given the references cannot be read", () => {
    it.effect("should fail to list them", () =>
      Effect.gen(function* () {
        // Given
        yield* seedDojo();

        // When
        const response = yield* listReferencesController({ dojoId: RUST });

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
