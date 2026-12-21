import type { DojoId } from "@dojo/api-schema";
import { Effect, Option } from "effect";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { ResourcesRepository } from "../../../domain/repositories/resources.repository";
import {
  type ResourcesContent,
  resourcesContract,
} from "../../../domain/services/resources-contract.service";
import { DojoNotFoundException } from "../../exceptions/dojo/dojo-not-found.exception";

export type GetResourcesRequest = { readonly dojoId: DojoId };

/** The resources as their view shows them: their groups, the text of a broken file, or none. */
export type ResourcesReading =
  | { readonly _tag: "Valid"; readonly content: ResourcesContent }
  | { readonly _tag: "Raw"; readonly text: string }
  | { readonly _tag: "Missing" };

export const getResources = Effect.fn("getResources")(function* (request: GetResourcesRequest) {
  const dojos = yield* DojoRepository;
  if (Option.isNone(yield* dojos.get(request.dojoId))) return yield* new DojoNotFoundException();
  const repository = yield* ResourcesRepository;
  const resources = yield* repository.get(request.dojoId);
  if (Option.isNone(resources)) return { _tag: "Missing" } satisfies ResourcesReading;
  const result = resourcesContract(resources.value.text);
  return (
    result._tag === "Valid"
      ? { _tag: "Valid", content: result.value }
      : { _tag: "Raw", text: resources.value.text }
  ) satisfies ResourcesReading;
});
