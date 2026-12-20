import type { DojoId } from "@dojo/api-schema";
import { useCallback } from "react";
import type { Dojo } from "../../../domain/entities/dojo.entity";
import { useDojos } from "./use-dojos.query";

/** One Dojo out of the list, which main answers in one read; `null` once it is known missing. */
export function useDojo(id: DojoId | null) {
  const select = useCallback(
    (dojos: ReadonlyArray<Dojo>) => dojos.find((dojo) => dojo.id === id) ?? null,
    [id],
  );
  return useDojos(select);
}
