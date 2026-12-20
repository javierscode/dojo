import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as Layer from "effect/Layer";
import * as ManagedRuntime from "effect/ManagedRuntime";
import { afterEach, describe, expect, it } from "vitest";
import * as InMemoryConnectionRepository from "../infrastructure/repositories/connection/in-memory-connection.repository";
import * as InMemoryServerEventRepository from "../infrastructure/repositories/server-event/in-memory-server-event.repository";
import { routeTree } from "../routeTree.gen";

const systemMatchMedia = window.matchMedia;

afterEach(() => {
  cleanup();
  window.matchMedia = systemMatchMedia;
  document.documentElement.className = "";
});

describe("LauncherPage", () => {
  describe("given the app opens at /", () => {
    it("should show the sidebar and the launcher, with no chat", async () => {
      // Given
      renderAt("/");

      // When
      await screen.findByRole("heading", { name: "What do you want to learn?" });

      // Then
      expect(screenState()).toEqual({
        navigation: true,
        showSidebar: false,
        chat: false,
        showChat: false,
      });
    });

    it("should hide the sidebar on ⌘B", async () => {
      // Given
      const user = await renderAt("/");

      // When
      await user.keyboard("{Meta>}b{/Meta}");

      // Then
      expect(screenState()).toEqual({
        navigation: false,
        showSidebar: true,
        chat: false,
        showChat: false,
      });
    });

    it("should show the sidebar again on a second ⌘B", async () => {
      // Given
      const user = await renderAt("/");
      await user.keyboard("{Meta>}b{/Meta}");

      // When
      await user.keyboard("{Meta>}b{/Meta}");

      // Then
      expect(screenState()).toEqual({
        navigation: true,
        showSidebar: false,
        chat: false,
        showChat: false,
      });
    });

    it("should ignore ⌃⌘B", async () => {
      // Given
      const user = await renderAt("/");

      // When
      await user.keyboard("{Control>}{Meta>}b{/Meta}{/Control}");

      // Then
      expect(screenState()).toEqual({
        navigation: true,
        showSidebar: false,
        chat: false,
        showChat: false,
      });
    });
  });

  describe("given the system in dark mode", () => {
    it("should load dark", async () => {
      // Given
      fakeColorScheme("dark");

      // When
      await renderAt("/");

      // Then
      expect(document.documentElement.classList.contains("dark")).toEqual(true);
    });

    it("should turn light when the system does", async () => {
      // Given
      const system = fakeColorScheme("dark");
      await renderAt("/");
      const before = document.documentElement.classList.contains("dark");

      // When
      system.change("light");

      // Then
      expect({ before, after: document.documentElement.classList.contains("dark") }).toEqual({
        before: true,
        after: false,
      });
    });
  });
});

async function renderAt(path: string) {
  const user = userEvent.setup();
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    context: {
      runtime: ManagedRuntime.make(
        Layer.mergeAll(InMemoryConnectionRepository.layer, InMemoryServerEventRepository.layer),
      ),
      queryClient: new QueryClient(),
    },
  });
  render(<RouterProvider router={router} />);
  await screen.findByRole("heading", { name: "What do you want to learn?" });
  return user;
}

function screenState() {
  return {
    navigation: screen.queryByRole("navigation") !== null,
    showSidebar: screen.queryByRole("button", { name: "Show sidebar" }) !== null,
    chat: screen.queryByRole("complementary") !== null,
    showChat: screen.queryByRole("button", { name: /chat/ }) !== null,
  };
}

// The system appearance is a boundary the test drives, so matchMedia answers from a switch.
function fakeColorScheme(scheme: "light" | "dark") {
  const listeners = new Set<(event: MediaQueryListEvent) => void>();
  let dark = scheme === "dark";
  window.matchMedia = (media: string) =>
    ({
      media,
      get matches() {
        return media === "(prefers-color-scheme: dark)" && dark;
      },
      onchange: null,
      addEventListener: (_: string, listener: (event: MediaQueryListEvent) => void) =>
        listeners.add(listener),
      removeEventListener: (_: string, listener: (event: MediaQueryListEvent) => void) =>
        listeners.delete(listener),
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => true,
    }) as MediaQueryList;
  return {
    change(next: "light" | "dark") {
      dark = next === "dark";
      for (const listener of listeners)
        listener({ matches: dark, media: "" } as MediaQueryListEvent);
    },
  };
}
