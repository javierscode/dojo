import { useQuery } from "@tanstack/react-query";
import { ConnectionRepository } from "@/domain/repositories/connection.repository";
import { useRuntime } from "@/application/contexts/app/runtime.context";

export function useConnection() {
  const runtime = useRuntime();
  return useQuery({
    queryKey: ["connection"],
    queryFn: ({ signal }) =>
      runtime.runPromise(
        ConnectionRepository.use((connections) => connections.get),
        { signal },
      ),
    retry: false,
  });
}
