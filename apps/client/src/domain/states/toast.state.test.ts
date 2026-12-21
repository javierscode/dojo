import { DojoId } from "@dojo/api-schema";
import { describe, expect, it } from "vitest";
import { dismiss, initialToast, restored, showArchived, type ToastState } from "./toast.state";

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");
const GO = DojoId.make("9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d");

describe("ToastState", () => {
  describe("given no toast", () => {
    it("should show the Dojo just archived", () => {
      // Given
      const toast = initialToast;

      // When
      const next = showArchived({ id: GO, name: "Go" }, { movedAway: false })(toast);

      // Then
      expect(next).toEqual({ status: "archived", dojoId: GO, name: "Go", movedAway: false });
    });
  });

  describe("given the open Dojo archived, which the learner moved away from", () => {
    it("should keep that it moved away, so Undo can go back", () => {
      // Given
      const toast = initialToast;

      // When
      const next = showArchived({ id: GO, name: "Go" }, { movedAway: true })(toast);

      // Then
      expect(next).toEqual({ status: "archived", dojoId: GO, name: "Go", movedAway: true });
    });
  });

  describe("given a Dojo's toast showing", () => {
    it("should replace it with the next Dojo archived", () => {
      // Given
      const toast: ToastState = {
        status: "archived",
        dojoId: RUST,
        name: "Rust",
        movedAway: false,
      };

      // When
      const next = showArchived({ id: GO, name: "Go" }, { movedAway: false })(toast);

      // Then
      expect(next).toEqual({ status: "archived", dojoId: GO, name: "Go", movedAway: false });
    });

    it("should dismiss it", () => {
      // Given
      const toast: ToastState = { status: "archived", dojoId: GO, name: "Go", movedAway: false };

      // When
      const next = dismiss(toast)(toast);

      // Then
      expect(next).toEqual({ status: "hidden" });
    });

    it("should dismiss it once that Dojo is restored", () => {
      // Given
      const toast: ToastState = { status: "archived", dojoId: GO, name: "Go", movedAway: false };

      // When
      const next = restored(GO)(toast);

      // Then
      expect(next).toEqual({ status: "hidden" });
    });

    it("should ignore another Dojo restored", () => {
      // Given
      const toast: ToastState = { status: "archived", dojoId: GO, name: "Go", movedAway: false };

      // When
      const next = restored(RUST)(toast);

      // Then
      expect(next).toBe(toast);
    });

    it("should ignore dismissing the one it replaced", () => {
      // Given
      const replaced: ToastState = { status: "archived", dojoId: GO, name: "Go", movedAway: false };
      const toast: ToastState = { status: "archived", dojoId: GO, name: "Go", movedAway: false };

      // When
      const next = dismiss(replaced)(toast);

      // Then
      expect(next).toBe(toast);
    });
  });
});
