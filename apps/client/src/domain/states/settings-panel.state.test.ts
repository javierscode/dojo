import { describe, expect, it } from "vitest";
import { checkPassed, close, finishFirstRun, open, toggle } from "./settings-panel.state";

describe("SettingsPanelState", () => {
  describe("given the panel closed", () => {
    it("should open it in the given mode", () => {
      // Given
      const panel = { status: "closed" } as const;

      // When
      const next = open("first-run")(panel);

      // Then
      expect(next).toEqual({ status: "open", mode: "first-run" });
    });

    it("should open it as settings on toggle", () => {
      // Given
      const panel = { status: "closed" } as const;

      // When
      const next = toggle(panel);

      // Then
      expect(next).toEqual({ status: "open", mode: "settings" });
    });

    it("should open it to reconnect", () => {
      // Given
      const panel = { status: "closed" } as const;

      // When
      const next = open("reconnect")(panel);

      // Then
      expect(next).toEqual({ status: "open", mode: "reconnect" });
    });

    it("should skip closing it", () => {
      // Given
      const panel = { status: "closed" } as const;

      // When
      const next = close(panel);

      // Then
      expect(next).toEqual({ status: "closed" });
    });
  });

  describe("given the panel open as settings", () => {
    it("should ignore the first run finishing", () => {
      // Given
      const panel = { status: "open", mode: "settings" } as const;

      // When
      const next = finishFirstRun(panel);

      // Then
      expect(next).toBe(panel);
    });

    it("should close it", () => {
      // Given
      const panel = { status: "open", mode: "settings" } as const;

      // When
      const next = close(panel);

      // Then
      expect(next).toEqual({ status: "closed" });
    });

    it("should stay open once a check passes", () => {
      // Given
      const panel = { status: "open", mode: "settings" } as const;

      // When
      const next = checkPassed(panel);

      // Then
      expect(next).toBe(panel);
    });

    it("should close it on toggle", () => {
      // Given
      const panel = { status: "open", mode: "settings" } as const;

      // When
      const next = toggle(panel);

      // Then
      expect(next).toEqual({ status: "closed" });
    });
  });

  describe("given the panel open for the first run", () => {
    it("should ignore close", () => {
      // Given
      const panel = { status: "open", mode: "first-run" } as const;

      // When
      const next = close(panel);

      // Then
      expect(next).toBe(panel);
    });

    it("should ignore toggle", () => {
      // Given
      const panel = { status: "open", mode: "first-run" } as const;

      // When
      const next = toggle(panel);

      // Then
      expect(next).toBe(panel);
    });

    it("should close it once the first run finishes", () => {
      // Given
      const panel = { status: "open", mode: "first-run" } as const;

      // When
      const next = finishFirstRun(panel);

      // Then
      expect(next).toEqual({ status: "closed" });
    });
  });

  describe("given the panel open to reconnect", () => {
    it("should ignore close", () => {
      // Given
      const panel = { status: "open", mode: "reconnect" } as const;

      // When
      const next = close(panel);

      // Then
      expect(next).toBe(panel);
    });

    it("should ignore toggle", () => {
      // Given
      const panel = { status: "open", mode: "reconnect" } as const;

      // When
      const next = toggle(panel);

      // Then
      expect(next).toBe(panel);
    });

    it("should close it once a check passes", () => {
      // Given
      const panel = { status: "open", mode: "reconnect" } as const;

      // When
      const next = checkPassed(panel);

      // Then
      expect(next).toEqual({ status: "closed" });
    });
  });
});
