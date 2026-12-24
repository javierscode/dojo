import { Effect, Layer } from "effect";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { ExternalLinkRepository } from "../../../domain/repositories/external-link.repository";

export const layer = (openExternal: (url: string) => Promise<void>) =>
  Layer.succeed(
    ExternalLinkRepository,
    ExternalLinkRepository.of({
      open: (url) =>
        Effect.tryPromise({
          try: () => openExternal(url),
          catch: (cause) => new InfrastructureException({ cause }),
        }),
    }),
  );
