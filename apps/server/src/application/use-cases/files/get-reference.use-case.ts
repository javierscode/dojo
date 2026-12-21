import type { DojoId, ReferenceSlug } from "@dojo/api-schema";
import { Effect, Option } from "effect";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { ReferenceRepository } from "../../../domain/repositories/reference.repository";
import {
  type ReferenceContent,
  referenceContract,
} from "../../../domain/services/reference-contract.service";
import { DojoNotFoundException } from "../../exceptions/dojo/dojo-not-found.exception";

export type GetReferenceRequest = { readonly dojoId: DojoId; readonly slug: ReferenceSlug };

/** A reference as the reader shows it: its parts, the text of a broken file, or none. */
export type ReferenceReading =
  | { readonly _tag: "Valid"; readonly slug: ReferenceSlug; readonly content: ReferenceContent }
  | { readonly _tag: "Raw"; readonly slug: ReferenceSlug; readonly text: string }
  | { readonly _tag: "Missing" };

export const getReference = Effect.fn("getReference")(function* (request: GetReferenceRequest) {
  const dojos = yield* DojoRepository;
  if (Option.isNone(yield* dojos.get(request.dojoId))) return yield* new DojoNotFoundException();
  const repository = yield* ReferenceRepository;
  const reference = yield* repository.get(request.dojoId, request.slug);
  if (Option.isNone(reference)) return { _tag: "Missing" } satisfies ReferenceReading;
  const result = referenceContract(reference.value.text);
  return (
    result._tag === "Valid"
      ? { _tag: "Valid", slug: request.slug, content: result.value }
      : { _tag: "Raw", slug: request.slug, text: reference.value.text }
  ) satisfies ReferenceReading;
});
