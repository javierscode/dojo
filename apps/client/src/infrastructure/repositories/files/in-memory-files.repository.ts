import type { DojoId } from "@dojo/api-schema";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Ref from "effect/Ref";
import type { LearningRecord } from "../../../domain/entities/learning-record.entity";
import type { Mission } from "../../../domain/entities/mission.entity";
import type { Reference, ReferenceSummary } from "../../../domain/entities/reference.entity";
import type { Resources } from "../../../domain/entities/resources.entity";
import { FilesRepository } from "../../../domain/repositories/files.repository";

/** Each Dojo's files as main reads them; a Dojo absent from a map has no such file yet. */
export class InMemoryFilesStore extends Context.Service<
  InMemoryFilesStore,
  {
    readonly missions: Ref.Ref<ReadonlyMap<DojoId, Mission>>;
    readonly resources: Ref.Ref<ReadonlyMap<DojoId, Resources>>;
    /** Newest first, as main lists them. */
    readonly learningRecords: Ref.Ref<ReadonlyMap<DojoId, ReadonlyArray<LearningRecord>>>;
    readonly references: Ref.Ref<
      ReadonlyMap<DojoId, ReadonlyArray<Exclude<Reference, { kind: "missing" }>>>
    >;
  }
>()("client/infrastructure/repositories/files/InMemoryFilesStore") {}

const storeLayer = Layer.effect(
  InMemoryFilesStore,
  Effect.gen(function* () {
    const missions = yield* Ref.make<ReadonlyMap<DojoId, Mission>>(new Map());
    const resources = yield* Ref.make<ReadonlyMap<DojoId, Resources>>(new Map());
    const learningRecords = yield* Ref.make<ReadonlyMap<DojoId, ReadonlyArray<LearningRecord>>>(
      new Map(),
    );
    const references = yield* Ref.make<
      ReadonlyMap<DojoId, ReadonlyArray<Exclude<Reference, { kind: "missing" }>>>
    >(new Map());
    return InMemoryFilesStore.of({ missions, resources, learningRecords, references });
  }),
);

export const layer = Layer.effect(
  FilesRepository,
  Effect.gen(function* () {
    const store = yield* InMemoryFilesStore;
    return FilesRepository.of({
      mission: (dojoId) =>
        Effect.map(
          Ref.get(store.missions),
          (missions): Mission => missions.get(dojoId) ?? { kind: "missing" },
        ),
      resources: (dojoId) =>
        Effect.map(
          Ref.get(store.resources),
          (resources): Resources => resources.get(dojoId) ?? { kind: "missing" },
        ),
      learningRecords: (dojoId) =>
        Effect.map(Ref.get(store.learningRecords), (records) => records.get(dojoId) ?? []),
      references: (dojoId) =>
        Effect.map(Ref.get(store.references), (references) =>
          (references.get(dojoId) ?? []).map((reference): ReferenceSummary => ({
            slug: reference.slug,
            title: reference.kind === "valid" ? reference.title : null,
          })),
        ),
      reference: (dojoId, slug) =>
        Effect.map(
          Ref.get(store.references),
          (references): Reference =>
            references.get(dojoId)?.find((reference) => reference.slug === slug) ?? {
              kind: "missing",
            },
        ),
    });
  }),
).pipe(Layer.provideMerge(storeLayer));
