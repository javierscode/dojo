import { DojoId, DojoTopic, Effort, ModelId } from "@dojo/api-schema";
import { type DateTime, Option, Schema } from "effect";
import { SessionId } from "../value-objects/session-id.vo";
import { SessionNativeId } from "../value-objects/session-native-id.vo";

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
}) {
  static create(input: {
    id: DojoId;
    topic: DojoTopic;
    createdAt: DateTime.Utc;
    model: Option.Option<ModelId>;
    effort: Option.Option<Effort>;
  }): Dojo {
    return new Dojo({ ...input, liveSession: Option.none(), missionSaved: false });
  }

  saveMission(): Dojo {
    return new Dojo({ ...this, missionSaved: true });
  }

  withModelAndEffort(model: ModelId, effort: Option.Option<Effort>): Dojo {
    return new Dojo({ ...this, model: Option.some(model), effort });
  }

  withLiveSession(session: LiveSession): Dojo {
    return new Dojo({ ...this, liveSession: Option.some(session) });
  }
}
