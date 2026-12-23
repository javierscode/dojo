import { QueryClient } from "@tanstack/react-query";

/** The app's query client. Tests build theirs here too, so they run with the same defaults. */
export function createQueryClient(): QueryClient {
  // Every call goes to main over local IPC, so none waits for the browser to report a network.
  return new QueryClient({
    defaultOptions: {
      queries: { networkMode: "always" },
      mutations: { networkMode: "always" },
    },
  });
}
