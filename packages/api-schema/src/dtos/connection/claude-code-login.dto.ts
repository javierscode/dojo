import * as Schema from "effect/Schema";

export const ClaudeCodeLoginDto = Schema.Struct({ found: Schema.Boolean });
export type ClaudeCodeLoginDto = typeof ClaudeCodeLoginDto.Type;
