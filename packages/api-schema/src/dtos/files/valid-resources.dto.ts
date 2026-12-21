import * as Schema from "effect/Schema";
import { ResourceDto } from "./resource.dto";

/** A `RESOURCES.md` that meets its contract; `stillMissing` is Markdown. */
export const ValidResourcesDto = Schema.Struct({
  kind: Schema.Literal("valid"),
  toLearnFrom: Schema.Array(ResourceDto),
  peopleToAsk: Schema.Array(ResourceDto),
  stillMissing: Schema.String,
});
export type ValidResourcesDto = typeof ValidResourcesDto.Type;
