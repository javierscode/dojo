import { DojoId, DojoTopic } from "@dojo/api-schema";
import { DateTime, Option } from "effect";
import { Dojo } from "./dojo.entity";

export function create(overrides: Partial<ConstructorParameters<typeof Dojo>[0]> = {}): Dojo {
  return new Dojo({
    id: DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f"),
    topic: DojoTopic.make("Rust para firmware"),
    liveSession: Option.none(),
    createdAt: DateTime.makeUnsafe("2026-12-20T12:00:00Z"),
    model: Option.none(),
    effort: Option.none(),
    missionSaved: false,
    proposal: Option.none(),
    archived: false,
    ...overrides,
  });
}
