import { DojoId, DojoTopic, LessonNumber, ModelId, SessionId } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { DateTime, Effect, type Layer, Option } from "effect";
import { LiveSession } from "../../../domain/entities/dojo.entity";
import * as DojoMother from "../../../domain/entities/dojo.mother";
import * as LessonProposalMother from "../../../domain/entities/lesson-proposal.mother";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { SessionNativeId } from "../../../domain/value-objects/session-native-id.vo";

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");
const BREAD = DojoId.make("9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d");

export const dojoRepositoryConformance = (layer: Layer.Layer<DojoRepository, unknown>): void => {
  describe("DojoRepository", () => {
    describe("given nothing was saved", () => {
      it.effect("should list no Dojos and find none", () =>
        Effect.gen(function* () {
          // Given
          const dojos = yield* DojoRepository;

          // When
          const listed = yield* dojos.list;

          // Then
          expect({ listed, found: yield* dojos.get(RUST) }).toEqual({
            listed: [],
            found: Option.none(),
          });
        }).pipe(Effect.provide(layer)),
      );
    });

    describe("given a saved Dojo", () => {
      it.effect("should get it back and list it", () =>
        Effect.gen(function* () {
          // Given
          const dojos = yield* DojoRepository;
          yield* dojos.save(DojoMother.create({ id: RUST }));

          // When
          const found = yield* dojos.get(RUST);

          // Then
          expect({ found, listed: yield* dojos.list }).toEqual({
            found: Option.some(DojoMother.create({ id: RUST })),
            listed: [DojoMother.create({ id: RUST })],
          });
        }).pipe(Effect.provide(layer)),
      );
    });

    describe("given a Dojo saved again with its live session", () => {
      it.effect("should get the last version, listed once", () =>
        Effect.gen(function* () {
          // Given
          const dojos = yield* DojoRepository;
          const live = new LiveSession({
            id: SessionId.make("5d1b8e2a-9c4f-4a7b-8e3d-2f6a1c0b9d8e"),
            nativeId: Option.some(SessionNativeId.make("native-1")),
          });
          yield* dojos.save(DojoMother.create({ id: RUST }));
          yield* dojos.save(DojoMother.create({ id: RUST, liveSession: Option.some(live) }));

          // When
          const found = yield* dojos.get(RUST);

          // Then
          expect({ found, listed: yield* dojos.list }).toEqual({
            found: Option.some(DojoMother.create({ id: RUST, liveSession: Option.some(live) })),
            listed: [DojoMother.create({ id: RUST, liveSession: Option.some(live) })],
          });
        }).pipe(Effect.provide(layer)),
      );
    });

    describe("given a Dojo saved with a model and effort", () => {
      it.effect("should get both back", () =>
        Effect.gen(function* () {
          // Given
          const dojos = yield* DojoRepository;
          const chosen = DojoMother.create({
            id: RUST,
            model: Option.some(ModelId.make("sonnet")),
            effort: Option.some("xhigh"),
          });
          yield* dojos.save(chosen);

          // When
          const found = yield* dojos.get(RUST);

          // Then
          expect(found).toEqual(Option.some(chosen));
        }).pipe(Effect.provide(layer)),
      );
    });

    describe("given a Dojo saved with its mission saved", () => {
      it.effect("should get it back with its mission saved", () =>
        Effect.gen(function* () {
          // Given
          const dojos = yield* DojoRepository;
          const saved = DojoMother.create({ id: RUST, missionSaved: true });
          yield* dojos.save(saved);

          // When
          const found = yield* dojos.get(RUST);

          // Then
          expect(found).toEqual(Option.some(saved));
        }).pipe(Effect.provide(layer)),
      );
    });

    describe("given an archived Dojo", () => {
      it.effect("should get it back archived", () =>
        Effect.gen(function* () {
          // Given
          const dojos = yield* DojoRepository;
          const archived = DojoMother.create({ id: RUST, archived: true });
          yield* dojos.save(archived);

          // When
          const found = yield* dojos.get(RUST);

          // Then
          expect(found).toEqual(Option.some(archived));
        }).pipe(Effect.provide(layer)),
      );
    });

    describe("given a Dojo saved with a proposal", () => {
      it.effect("should get the proposal back, with and without a warm-up", () =>
        Effect.gen(function* () {
          // Given
          const dojos = yield* DojoRepository;
          const first = DojoMother.create({
            id: RUST,
            proposal: Option.some(LessonProposalMother.create()),
          });
          const second = DojoMother.create({
            id: BREAD,
            proposal: Option.some(
              LessonProposalMother.create({
                number: LessonNumber.make(2),
                warmup: Option.some("Moves, the question missed last time."),
              }),
            ),
          });
          yield* dojos.save(first);
          yield* dojos.save(second);

          // When
          const found = [yield* dojos.get(RUST), yield* dojos.get(BREAD)];

          // Then
          expect(found).toEqual([Option.some(first), Option.some(second)]);
        }).pipe(Effect.provide(layer)),
      );
    });

    describe("given a saved Dojo to update", () => {
      it.effect("should save the change and give it back", () =>
        Effect.gen(function* () {
          // Given
          const dojos = yield* DojoRepository;
          yield* dojos.save(DojoMother.create({ id: RUST }));

          // When
          const updated = yield* dojos.update(RUST, (dojo) =>
            dojo.withModelAndEffort(ModelId.make("sonnet"), Option.some("high")),
          );

          // Then
          const expected = DojoMother.create({
            id: RUST,
            model: Option.some(ModelId.make("sonnet")),
            effort: Option.some("high"),
          });
          expect({ updated, found: yield* dojos.get(RUST) }).toEqual({
            updated: Option.some(expected),
            found: Option.some(expected),
          });
        }).pipe(Effect.provide(layer)),
      );

      it.effect("should keep both of two changes made at once", () =>
        Effect.gen(function* () {
          // Given
          const dojos = yield* DojoRepository;
          const live = new LiveSession({
            id: SessionId.make("5d1b8e2a-9c4f-4a7b-8e3d-2f6a1c0b9d8e"),
            nativeId: Option.some(SessionNativeId.make("native-1")),
          });
          yield* dojos.save(DojoMother.create({ id: RUST }));

          // When
          yield* Effect.all(
            [
              dojos.update(RUST, (dojo) =>
                dojo.withModelAndEffort(ModelId.make("sonnet"), Option.none()),
              ),
              dojos.update(RUST, (dojo) => dojo.withLiveSession(live)),
            ],
            { concurrency: "unbounded" },
          );

          // Then
          expect(yield* dojos.get(RUST)).toEqual(
            Option.some(
              DojoMother.create({
                id: RUST,
                model: Option.some(ModelId.make("sonnet")),
                liveSession: Option.some(live),
              }),
            ),
          );
        }).pipe(Effect.provide(layer)),
      );
    });

    describe("given a saved Dojo archived, then restored", () => {
      it.effect("should get it back archived, then active", () =>
        Effect.gen(function* () {
          // Given
          const dojos = yield* DojoRepository;
          yield* dojos.save(DojoMother.create({ id: RUST, missionSaved: true }));

          // When
          const archived = yield* dojos.update(RUST, (dojo) => dojo.archive());
          const restored = yield* dojos.update(RUST, (dojo) => dojo.restore());

          // Then
          expect({ archived, restored, found: yield* dojos.get(RUST) }).toEqual({
            archived: Option.some(
              DojoMother.create({ id: RUST, missionSaved: true, archived: true }),
            ),
            restored: Option.some(DojoMother.create({ id: RUST, missionSaved: true })),
            found: Option.some(DojoMother.create({ id: RUST, missionSaved: true })),
          });
        }).pipe(Effect.provide(layer)),
      );
    });

    describe("given no Dojo to update", () => {
      it.effect("should ignore the change and give none back", () =>
        Effect.gen(function* () {
          // Given
          const dojos = yield* DojoRepository;

          // When
          const updated = yield* dojos.update(RUST, (dojo) =>
            dojo.withModelAndEffort(ModelId.make("sonnet"), Option.none()),
          );

          // Then
          expect({ updated, listed: yield* dojos.list }).toEqual({
            updated: Option.none(),
            listed: [],
          });
        }).pipe(Effect.provide(layer)),
      );
    });

    describe("given two saved Dojos", () => {
      it.effect("should list both", () =>
        Effect.gen(function* () {
          // Given
          const dojos = yield* DojoRepository;
          const bread = DojoMother.create({
            id: BREAD,
            topic: DojoTopic.make("pan de masa madre"),
            createdAt: DateTime.makeUnsafe("2026-12-21T08:30:00Z"),
          });
          yield* dojos.save(DojoMother.create({ id: RUST }));
          yield* dojos.save(bread);

          // When
          const listed = yield* dojos.list;

          // Then
          expect([...listed].sort((a, b) => a.id.localeCompare(b.id))).toEqual([
            DojoMother.create({ id: RUST }),
            bread,
          ]);
        }).pipe(Effect.provide(layer)),
      );

      it.effect("should give each its own folder, named by its id", () =>
        Effect.gen(function* () {
          // Given
          const dojos = yield* DojoRepository;

          // When
          const folders = [dojos.folder(RUST), dojos.folder(BREAD)];

          // Then
          expect(folders.map((folder) => folder.split("/").at(-1))).toEqual([RUST, BREAD]);
        }).pipe(Effect.provide(layer)),
      );
    });
  });
};
