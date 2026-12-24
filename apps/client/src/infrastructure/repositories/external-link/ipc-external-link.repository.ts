import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { ExternalLinkRepository } from "@/domain/repositories/external-link.repository";
import { type Invoke, send, unexpected } from "@/infrastructure/ipc-transport";

export const layer = (invoke: Invoke) =>
  Layer.succeed(
    ExternalLinkRepository,
    ExternalLinkRepository.of({
      // A second invoke would open a second browser tab, so a failed one is not retried.
      open: (url) =>
        send(invoke, "app.openExternal", { url }, { retry: false }).pipe(
          Effect.flatMap((response) =>
            response.status === 200 ? Effect.void : Effect.fail(unexpected(response)),
          ),
        ),
    }),
  );
