import { type DojoId, ReferenceSlug } from "@dojo/api-schema";
import { Effect, Option, Schema } from "effect";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { ReferenceRepository } from "../../../domain/repositories/reference.repository";
import { referenceContract } from "../../../domain/services/reference-contract.service";
import { DojoNotFoundException } from "../../exceptions/dojo/dojo-not-found.exception";

export type ListReferencesRequest = { readonly dojoId: DojoId };

/** A reference as its list shows it; a reference that breaks its contract has no title. */
export type ReferenceSummary = {
  readonly slug: ReferenceSlug;
  readonly title: Option.Option<string>;
};

/**
 * The Dojo's references, by slug. A file whose name is no slug is left out, since the reader
 * could never open it.
 */
export const listReferences = Effect.fn("listReferences")(function* (
  request: ListReferencesRequest,
) {
  const dojos = yield* DojoRepository;
  if (Option.isNone(yield* dojos.get(request.dojoId))) return yield* new DojoNotFoundException();
  const repository = yield* ReferenceRepository;
  const references = yield* repository.list(request.dojoId);
  return references.flatMap((reference): ReadonlyArray<ReferenceSummary> => {
    if (!isSlug(reference.slug)) return [];
    const result = referenceContract(reference.text);
    return [
      {
        slug: reference.slug,
        title: result._tag === "Valid" ? Option.some(result.value.title) : Option.none(),
      },
    ];
  });
});

const isSlug = Schema.is(ReferenceSlug);
