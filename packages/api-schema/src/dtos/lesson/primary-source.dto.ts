import * as Schema from "effect/Schema";
import { WebUrl } from "../../value-objects/web-url.vo";

export const PrimarySourceDto = Schema.Struct({ title: Schema.String, url: WebUrl });
export type PrimarySourceDto = typeof PrimarySourceDto.Type;
