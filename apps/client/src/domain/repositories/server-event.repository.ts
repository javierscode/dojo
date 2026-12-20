import type * as Api from "@dojo/api-schema";
import * as Context from "effect/Context";

// Plain callbacks rather than a Stream, to keep Effect's streaming out of the bundle.
export class ServerEventRepository extends Context.Service<
  ServerEventRepository,
  {
    readonly subscribe: (topic: Api.Topic, onEvent: (event: unknown) => void) => () => void;
  }
>()("client/domain/repositories/ServerEventRepository") {}
