import type { WebUrl } from "@dojo/api-schema";
import { Context, type Effect } from "effect";
import type { InfrastructureException } from "@/domain/exceptions/infrastructure.exception";

/** The system browser, where web links leave the app. */
export class ExternalLinkRepository extends Context.Service<
  ExternalLinkRepository,
  { readonly open: (url: WebUrl) => Effect.Effect<void, InfrastructureException> }
>()("server/domain/repositories/ExternalLinkRepository") {}
