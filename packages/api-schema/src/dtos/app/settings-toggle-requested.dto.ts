import * as Schema from "effect/Schema";

export const SettingsToggleRequestedDto = Schema.TaggedStruct("SettingsToggleRequested", {});
export type SettingsToggleRequestedDto = typeof SettingsToggleRequestedDto.Type;
