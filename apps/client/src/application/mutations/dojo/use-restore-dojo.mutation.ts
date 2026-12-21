import type { DojoId } from "@dojo/api-schema";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Dojo } from "../../../domain/entities/dojo.entity";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { useRuntime } from "../../contexts/app/runtime.context";

export function useRestoreDojo() {
  const runtime = useRuntime();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: DojoId) =>
      runtime.runPromise(DojoRepository.use((dojos) => dojos.restore(id))),
    onSuccess: (_, id) => {
      queryClient.setQueryData<ReadonlyArray<Dojo>>(["dojos"], (dojos) =>
        dojos?.map((dojo) => (dojo.id === id ? new Dojo({ ...dojo, archived: false }) : dojo)),
      );
      return queryClient.invalidateQueries({ queryKey: ["dojos"] });
    },
  });
}
