import { DojoId, DojoTopic } from "@dojo/api-schema";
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
}) {
  static create(input: { id: DojoId; topic: DojoTopic; createdAt: DateTime.Utc }): Dojo {
    return new Dojo({ ...input, liveSession: Option.none() });
  }

  withLiveSession(session: LiveSession): Dojo {
    return new Dojo({ ...this, liveSession: Option.some(session) });
  }
}
