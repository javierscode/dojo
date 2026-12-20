import type { ConnectionMethod } from "@dojo/api-schema";

export type ConnectionMethodNameProps = { method: ConnectionMethod };

/** How a connection is named in a sentence, as in "your Claude Code login". */
export function ConnectionMethodName({ method }: ConnectionMethodNameProps) {
  return method === "claude-code" ? "Claude Code login" : "API key";
}
