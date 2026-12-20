import "@tanstack/react-query";
import type { InfrastructureException } from "./domain/exceptions/infrastructure.exception";
import type { InvalidApiKeyException } from "./domain/exceptions/invalid-api-key.exception";
import type { NoApiKeyException } from "./domain/exceptions/no-api-key.exception";

declare module "@tanstack/react-query" {
  interface Register {
    defaultError: InfrastructureException | InvalidApiKeyException | NoApiKeyException;
  }
}
