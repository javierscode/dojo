import * as Schema from "effect/Schema";
import { WebUrl } from "../../value-objects/web-url.vo";

export const OpenExternalRequestDto = Schema.Struct({ url: WebUrl });
export type OpenExternalRequestDto = typeof OpenExternalRequestDto.Type;
