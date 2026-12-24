import type { DojoId } from "@dojo/api-schema";
import { Context, type Effect } from "effect";
import type { TranscriptEntry } from "../entities/transcript-entry.entity";
import type { InfrastructureException } from "../exceptions/infrastructure.exception";
import type { SessionId } from "../value-objects/session-id.vo";

/** Each session's transcript, append-only, kept in the Dojo it belongs to. */
export class TranscriptRepository extends Context.Service<
  TranscriptRepository,
  {
    readonly append: (
      dojoId: DojoId,
      sessionId: SessionId,
      entry: TranscriptEntry,
    ) => Effect.Effect<void, InfrastructureException>;
    /** In the order appended; empty for a session with no transcript yet. */
    readonly read: (
      dojoId: DojoId,
      sessionId: SessionId,
    ) => Effect.Effect<ReadonlyArray<TranscriptEntry>, InfrastructureException>;
  }
>()("server/domain/repositories/TranscriptRepository") {}
