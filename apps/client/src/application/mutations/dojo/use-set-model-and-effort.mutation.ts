import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Dojo } from "../../../domain/entities/dojo.entity";
import {
  DojoRepository,
  type SetModelAndEffortInput,
} from "../../../domain/repositories/dojo.repository";
import { useRuntime } from "../../contexts/app/runtime.context";

export function useSetModelAndEffort() {
  const runtime = useRuntime();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SetModelAndEffortInput) =>
      runtime.runPromise(DojoRepository.use((dojos) => dojos.setModelAndEffort(input))),
    onSuccess: (choice, { dojoId }) =>
      queryClient.setQueryData<ReadonlyArray<Dojo>>(["dojos"], (dojos) =>
        dojos?.map((dojo) => (dojo.id === dojoId ? new Dojo({ ...dojo, ...choice }) : dojo)),
      ),
  });
}
