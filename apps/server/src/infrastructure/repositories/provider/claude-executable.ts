import { join } from "node:path";

/**
 * Where the Claude CLI lives. Packaged, it is unpacked from the asar, where the SDK's own lookup
 * cannot reach it; unpackaged, the SDK finds its optional dependency itself.
 */
export const resolveClaudeExecutable = (input: {
  isPackaged: boolean;
  resourcesPath: string;
  arch: string;
}): string | undefined => {
  if (!input.isPackaged) return undefined;
  return join(
    input.resourcesPath,
    "app.asar.unpacked/node_modules/@anthropic-ai",
    `claude-agent-sdk-darwin-${input.arch}`,
    "claude",
  );
};
