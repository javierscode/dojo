import { describe, expect, it } from "vitest";
import {
  canContinue,
  checkFailed,
  checkPassed,
  initialConnectionCheck,
} from "./connection-check.state";

describe("ConnectionCheckState", () => {
  describe("given nothing checked", () => {
    it("should pass the first-run check without calling it a switch", () => {
      // Given
      const check = initialConnectionCheck;

      // When
      const next = checkPassed("api-key", { mode: "first-run", inUse: null })(check);

      // Then
      expect(next).toEqual({ status: "passed", method: "api-key", switched: false });
    });

    it("should pass a check in Settings as a switch from another method", () => {
      // Given
      const check = initialConnectionCheck;

      // When
      const next = checkPassed("api-key", { mode: "settings", inUse: "claude-code" })(check);

      // Then
      expect(next).toEqual({ status: "passed", method: "api-key", switched: true });
    });

    it("should pass a check in Settings of the method in use without calling it a switch", () => {
      // Given
      const check = initialConnectionCheck;

      // When
      const next = checkPassed("api-key", { mode: "settings", inUse: "api-key" })(check);

      // Then
      expect(next).toEqual({ status: "passed", method: "api-key", switched: false });
    });

    it("should fail a check with its reason", () => {
      // Given
      const check = initialConnectionCheck;

      // When
      const next = checkFailed("api-key", "invalid-key")(check);

      // Then
      expect(next).toEqual({ status: "failed", method: "api-key", reason: "invalid-key" });
    });

    it("should skip Continue", () => {
      // Given
      const check = initialConnectionCheck;

      // When
      const allowed = canContinue(check, "api-key");

      // Then
      expect(allowed).toEqual(false);
    });
  });

  describe("given a passed check", () => {
    it("should continue with the method that passed", () => {
      // Given
      const check = checkPassed("api-key", { mode: "first-run", inUse: null })(
        initialConnectionCheck,
      );

      // When
      const allowed = {
        same: canContinue(check, "api-key"),
        other: canContinue(check, "claude-code"),
      };

      // Then
      expect(allowed).toEqual({ same: true, other: false });
    });
  });
});
