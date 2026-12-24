import type { WebUrl } from "@dojo/api-schema";
import { Effect } from "effect";
import { ExternalLinkRepository } from "../../../domain/repositories/external-link.repository";

export type OpenExternalRequest = { readonly url: WebUrl };

export const openExternal = Effect.fn("openExternal")(function* (request: OpenExternalRequest) {
  const links = yield* ExternalLinkRepository;
  yield* links.open(request.url);
});
