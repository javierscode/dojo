import { useQuery } from "@tanstack/react-query";
import { ConnectionRepository } from "../../../domain/repositories/connection.repository";
import { useRuntime } from "../../contexts/app/runtime.context";
import { useConnection } from "./use-connection.query";

/** The models the connection in use offers; waits until one is in use. */
export function useModels() {
  const runtime = useRuntime();
  const { data: connection } = useConnection();
  const inUse = connection?.inUse ?? null;
  return useQuery({
    queryKey: ["models", inUse],
    queryFn: ({ signal }) =>
      runtime.runPromise(
        ConnectionRepository.use((connections) => connections.listModels),
        { signal },
      ),
    enabled: inUse !== null,
    staleTime: Infinity,
    retry: false,
  });
}
