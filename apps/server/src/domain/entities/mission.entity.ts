import { Schema } from "effect";

/** `MISSION.md` as the tutor wrote it; `missionContract` reads its parts. */
export class Mission extends Schema.Class<Mission, { readonly brand: unique symbol }>("Mission")({
  text: Schema.String,
}) {}
