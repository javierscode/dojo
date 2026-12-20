import "@tanstack/react-query";
import type { InfrastructureException } from "./domain/exceptions/infrastructure.exception";

declare module "@tanstack/react-query" {
  interface Register {
    defaultError: InfrastructureException;
  }
}
