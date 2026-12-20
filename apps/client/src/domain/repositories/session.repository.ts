import { DojoId, type Seq } from "@dojo/api-schema";
import * as Context from "effect/Context";
import type * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import type { Transcript } from "../entities/transcript.entity";
import type { InfrastructureException } from "../exceptions/infrastructure.exception";
import { Message } from "../value-objects/message.vo";

export const SendMessageInput = Schema.Struct({ dojoId: DojoId, message: Message });
export type SendMessageInput = typeof SendMessageInput.Type;

export class SessionRepository extends Context.Service<
  SessionRepository,
  {
    readonly transcript: (dojoId: DojoId) => Effect.Effect<Transcript, InfrastructureException>;
    /** Gives the Dojo's `seq` once the message is in its transcript. */
    readonly send: (input: SendMessageInput) => Effect.Effect<Seq, InfrastructureException>;
  }
>()("client/domain/repositories/SessionRepository") {}
