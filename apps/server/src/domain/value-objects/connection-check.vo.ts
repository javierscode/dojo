import { Schema } from "effect";

export const ConnectionCheck = Schema.Literals(["passed", "invalid-key", "no-login"]);
export type ConnectionCheck = typeof ConnectionCheck.Type;
