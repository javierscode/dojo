import { DojoId, DojoTopic, Effort, ModelId, SessionId } from "@dojo/api-schema";
import { type DateTime, Option, Schema } from "effect";
import { SessionNativeId } from "@/domain/value-objects/session-native-id.vo";
import { LessonProposal } from "./lesson-proposal.entity";

/** The session the Dojo talks to now; its native id stays empty until the provider names it. */
export class LiveSession extends Schema.Class<LiveSession, { readonly brand: unique symbol }>(
  "LiveSession",
)({
  id: SessionId,
  nativeId: Schema.Option(SessionNativeId),
}) {}

export class Dojo extends Schema.Class<Dojo, { readonly brand: unique symbol }>("Dojo")({
  id: DojoId,
  topic: DojoTopic,
  liveSession: Schema.Option(LiveSession),
  createdAt: Schema.DateTimeUtc,
  /** The last model and effort chosen, which a new session starts with; none leaves it to Claude. */
  model: Schema.Option(ModelId),
  effort: Schema.Option(Effort),
  /** Whether the tutor ever wrote a mission that met its contract, which ends the interview. */
  missionSaved: Schema.Boolean,
  /** The lesson being agreed in the chat, until it is published. */
  proposal: Schema.Option(LessonProposal),
  /** An archived Dojo keeps its files, but lists apart from the active ones. */
  archived: Schema.Boolean,
}) {
  static create(input: {
    id: DojoId;
    topic: DojoTopic;
    createdAt: DateTime.Utc;
    model: Option.Option<ModelId>;
    effort: Option.Option<Effort>;
  }): Dojo {
    return new Dojo({
      ...input,
      liveSession: Option.none(),
      missionSaved: false,
      proposal: Option.none(),
      archived: false,
    });
  }

  /** Replaces any earlier proposal. */
  propose(proposal: LessonProposal): Dojo {
    return new Dojo({ ...this, proposal: Option.some(proposal) });
  }

  /** Publishing the lesson ends its agreeing. */
  endProposal(): Dojo {
    return new Dojo({ ...this, proposal: Option.none() });
  }

  saveMission(): Dojo {
    return new Dojo({ ...this, missionSaved: true });
  }

  withModelAndEffort(model: ModelId, effort: Option.Option<Effort>): Dojo {
    return new Dojo({ ...this, model: Option.some(model), effort });
  }

  archive(): Dojo {
    return new Dojo({ ...this, archived: true });
  }

  restore(): Dojo {
    return new Dojo({ ...this, archived: false });
  }

  withLiveSession(session: LiveSession): Dojo {
    return new Dojo({ ...this, liveSession: Option.some(session) });
  }
}
