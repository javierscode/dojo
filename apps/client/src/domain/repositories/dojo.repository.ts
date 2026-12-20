import { DojoTopic } from "@dojo/api-schema";
import * as Context from "effect/Context";
import type * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import type { Dojo } from "../entities/dojo.entity";
import type { InfrastructureException } from "../exceptions/infrastructure.exception";

export const CreateDojoInput = Schema.Struct({ topic: DojoTopic });
export type CreateDojoInput = typeof CreateDojoInput.Type;

export class DojoRepository extends Context.Service<
  DojoRepository,
  {
    /** Newest first. */
    readonly list: Effect.Effect<ReadonlyArray<Dojo>, InfrastructureException>;
    /** Creates the Dojo and starts its tutor on the kickoff. */
    readonly create: (input: CreateDojoInput) => Effect.Effect<Dojo, InfrastructureException>;
  }
>()("client/domain/repositories/DojoRepository") {}
