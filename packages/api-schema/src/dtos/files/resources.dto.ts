import * as Schema from "effect/Schema";
import { MissingResourcesDto } from "./missing-resources.dto";
import { RawResourcesDto } from "./raw-resources.dto";
import { ValidResourcesDto } from "./valid-resources.dto";

export const ResourcesDto = Schema.Union([ValidResourcesDto, RawResourcesDto, MissingResourcesDto]);
export type ResourcesDto = typeof ResourcesDto.Type;
