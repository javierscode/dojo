import { ApiKey } from "@dojo/api-schema";
import { Schema } from "effect";

export const Credentials = Schema.Union([
  Schema.Struct({ method: Schema.Literal("api-key"), apiKey: Schema.Redacted(ApiKey) }),
  Schema.Struct({ method: Schema.Literal("claude-code") }),
]);
export type Credentials = typeof Credentials.Type;
