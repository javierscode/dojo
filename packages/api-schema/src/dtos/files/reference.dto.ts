import * as Schema from "effect/Schema";
import { MissingReferenceDto } from "./missing-reference.dto";
import { RawReferenceDto } from "./raw-reference.dto";
import { ValidReferenceDto } from "./valid-reference.dto";

export const ReferenceDto = Schema.Union([ValidReferenceDto, RawReferenceDto, MissingReferenceDto]);
export type ReferenceDto = typeof ReferenceDto.Type;
