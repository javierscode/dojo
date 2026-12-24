import type { DojoId, SessionId } from "@dojo/api-schema";
import { Context, type Effect } from "effect";
import type { TranscriptEntry } from "@/domain/entities/transcript-entry.entity";
import type { InfrastructureException } from "@/domain/exceptions/infrastructure.exception";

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
