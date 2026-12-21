import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { ReferenceSlug } from "../../value-objects/reference-slug.vo";

export const GetReferenceRequestDto = Schema.Struct({ dojoId: DojoId, slug: ReferenceSlug });
export type GetReferenceRequestDto = typeof GetReferenceRequestDto.Type;
