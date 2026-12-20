import { describe, expect, it } from "vitest";
import { resolveClaudeExecutable } from "./claude-executable";

describe("resolveClaudeExecutable", () => {
  describe("given a packaged app", () => {
    it("should pick the CLI unpacked from the asar, for the app's architecture", () => {
      // Given
      const input = {
        isPackaged: true,
        resourcesPath: "/Applications/Dojo.app/Contents/Resources",
        arch: "arm64",
      };

      // When
      const executable = resolveClaudeExecutable(input);

      // Then
      expect(executable).toEqual(
        "/Applications/Dojo.app/Contents/Resources/app.asar.unpacked/node_modules/@anthropic-ai/claude-agent-sdk-darwin-arm64/claude",
      );
    });
  });

  describe("given an unpackaged app", () => {
    it("should leave the choice to the SDK", () => {
      // Given
      const input = { isPackaged: false, resourcesPath: "/electron/Resources", arch: "x64" };

      // When
      const executable = resolveClaudeExecutable(input);

      // Then
      expect(executable).toEqual(undefined);
    });
  });
});
