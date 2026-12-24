import { describe, expect, it } from "vitest";
import { resolveUserDataPath } from "./user-data-path";

describe("resolveUserDataPath", () => {
  describe("given DOJO_USER_DATA is set", () => {
    it("should pick that folder, even when packaged", () => {
      // Given
      const input = { env: { DOJO_USER_DATA: "/x" }, isPackaged: true, appData: "/a" };

      // When
      const userData = resolveUserDataPath(input);

      // Then
      expect(userData).toEqual("/x");
    });
  });

  describe("given an unpackaged app", () => {
    it("should pick Dojo Dev under appData", () => {
      // Given
      const input = { env: {}, isPackaged: false, appData: "/a" };

      // When
      const userData = resolveUserDataPath(input);

      // Then
      expect(userData).toEqual("/a/Dojo Dev");
    });
  });

  describe("given a packaged app", () => {
    it("should skip choosing, keeping Electron's default", () => {
      // Given
      const input = { env: {}, isPackaged: true, appData: "/a" };

      // When
      const userData = resolveUserDataPath(input);

      // Then
      expect(userData).toEqual(undefined);
    });
  });
});
