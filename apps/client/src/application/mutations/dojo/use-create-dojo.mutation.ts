import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Dojo } from "../../../domain/entities/dojo.entity";
import { type CreateDojoInput, DojoRepository } from "../../../domain/repositories/dojo.repository";
import { useRuntime } from "../../contexts/app/runtime.context";

export function useCreateDojo() {
  const runtime = useRuntime();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateDojoInput) =>
      runtime.runPromise(DojoRepository.use((dojos) => dojos.create(input))),
    // The new Dojo goes in at once, so its page has it before the list comes back.
    onSuccess: (dojo) => {
      queryClient.setQueryData<ReadonlyArray<Dojo>>(["dojos"], (dojos = []) => [dojo, ...dojos]);
      return queryClient.invalidateQueries({ queryKey: ["dojos"] });
    },
  });
}
