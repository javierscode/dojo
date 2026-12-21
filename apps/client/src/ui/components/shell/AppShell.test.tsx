import { cleanup, isInaccessible, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { SelectiveProvider } from "react-selective-context";
import { afterEach, describe, expect, it } from "vitest";
import { LayoutContext } from "../../../application/contexts/layout/layout.context";
import { SettingsPanelContext } from "../../../application/contexts/settings/settings-panel.context";
import { initialLayout } from "../../../domain/states/layout.state";
import { initialSettingsPanel } from "../../../domain/states/settings-panel.state";
import { AppShell } from "./AppShell";

afterEach(cleanup);

describe("AppShell", () => {
  describe("given a chat slot", () => {
    it("should hide the chat on ⌥⌘B", async () => {
      // Given
      const user = renderShell();

      // When
      await user.keyboard("{Meta>}{Alt>}b{/Alt}{/Meta}");

      // Then
      expect(screenState()).toEqual({ chat: false, showChat: true });
    });

    it("should show the chat again from the title bar", async () => {
      // Given
      const user = renderShell();
      await user.keyboard("{Meta>}{Alt>}b{/Alt}{/Meta}");

      // When
      await user.click(screen.getByRole("button", { name: "Show chat" }));

      // Then
      expect(screenState()).toEqual({ chat: true, showChat: false });
    });

    it("should ignore ⇧⌥⌘B", async () => {
      // Given
      const user = renderShell();

      // When
      await user.keyboard("{Meta>}{Alt>}{Shift>}b{/Shift}{/Alt}{/Meta}");

      // Then
      expect(screenState()).toEqual({ chat: true, showChat: false });
    });

    it("should name ⌥⌘B in the show chat tooltip", async () => {
      // Given
      const user = renderShell();
      await user.keyboard("{Meta>}{Alt>}b{/Alt}{/Meta}");

      // When
      await user.hover(screen.getByRole("button", { name: "Show chat" }));

      // Then
      const kbd = await screen.findByText("⌥⌘B", { selector: "kbd" });
      expect(kbd.parentElement?.textContent).toEqual("Show chat⌥⌘B");
    });
  });

  describe("given a chat header", () => {
    it("should show it in the chat's bar, before the toggle", () => {
      // Given
      renderShell(<span>Tutor</span>);

      // When
      const bar = screen.getByRole("button", { name: "Hide chat" }).parentElement;

      // Then
      expect(
        [...(bar?.querySelectorAll("span, button") ?? [])].map(
          (node) => node.textContent || node.getAttribute("aria-label"),
        ),
      ).toEqual(["Tutor", "Hide chat"]);
    });
  });

  describe("given the sidebar shown", () => {
    it("should name ⌘B in the hide sidebar tooltip", async () => {
      // Given
      const user = renderShell();

      // When
      await user.hover(screen.getByRole("button", { name: "Hide sidebar" }));

      // Then
      const kbd = await screen.findByText("⌘B", { selector: "kbd" });
      expect(kbd.parentElement?.textContent).toEqual("Hide sidebar⌘B");
    });
  });
});

function renderShell(chatHeader?: ReactNode) {
  const user = userEvent.setup();
  render(
    <SelectiveProvider context={LayoutContext} initialState={initialLayout}>
      <SelectiveProvider context={SettingsPanelContext} initialState={initialSettingsPanel}>
        <AppShell sidebar={<p>Sidebar</p>} chat={<p>Chat</p>} chatHeader={chatHeader}>
          <h1>Centre</h1>
        </AppShell>
      </SelectiveProvider>
    </SelectiveProvider>,
  );
  return user;
}

function screenState() {
  return {
    chat: !isInaccessible(screen.getByText("Chat")),
    showChat: screen.queryByRole("button", { name: "Show chat" }) !== null,
  };
}
