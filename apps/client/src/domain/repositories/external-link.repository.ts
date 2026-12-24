import * as Context from "effect/Context";
import type * as Effect from "effect/Effect";
import type { InfrastructureException } from "@/domain/exceptions/infrastructure.exception";

/** The system browser, where a web link opens instead of in the app's window. */
export class ExternalLinkRepository extends Context.Service<
  ExternalLinkRepository,
  { readonly open: (url: string) => Effect.Effect<void, InfrastructureException> }
>()("client/domain/repositories/ExternalLinkRepository") {}
