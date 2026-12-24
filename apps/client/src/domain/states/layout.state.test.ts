import { describe, expect, it } from "vitest";
import { toggleChat, toggleSidebar } from "./layout.state";

describe("LayoutState", () => {
  describe("given both sides shown", () => {
    it("should hide the sidebar", () => {
      // Given
      const layout = { sidebar: "shown", chat: "shown" } as const;

      // When
      const next = toggleSidebar(layout);

      // Then
      expect(next).toEqual({ sidebar: "hidden", chat: "shown" });
    });

    it("should hide the chat", () => {
      // Given
      const layout = { sidebar: "shown", chat: "shown" } as const;

      // When
      const next = toggleChat(layout);

      // Then
      expect(next).toEqual({ sidebar: "shown", chat: "hidden" });
    });
  });

  describe("given the sidebar hidden", () => {
    it("should hide the chat too", () => {
      // Given
      const layout = { sidebar: "hidden", chat: "shown" } as const;

      // When
      const next = toggleChat(layout);

      // Then
      expect(next).toEqual({ sidebar: "hidden", chat: "hidden" });
    });

    it("should show the sidebar", () => {
      // Given
      const layout = { sidebar: "hidden", chat: "hidden" } as const;

      // When
      const next = toggleSidebar(layout);

      // Then
      expect(next).toEqual({ sidebar: "shown", chat: "hidden" });
    });
  });
});
