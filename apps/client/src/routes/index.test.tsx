import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as Layer from "effect/Layer";
import * as ManagedRuntime from "effect/ManagedRuntime";
import * as Ref from "effect/Ref";
import { afterEach, describe, expect, it } from "vitest";
import { Connection } from "../domain/entities/connection.entity";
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
      const { user } = await renderAt("/");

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
      const { user } = await renderAt("/");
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
      const { user } = await renderAt("/");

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

  describe("given no connection in use", () => {
    it("should lock the launcher beside the first-run panel", async () => {
      // Given
      await renderAt("/", { connection: { inUse: null, hasApiKey: false } });

      // When
      const panel = await screen.findByRole("region", { name: "Connect Claude" });

      // Then
      expect({ launcher: launcherState(), panel: panelState(panel) }).toEqual({
        launcher: { disabled: true, placeholder: "Connect Claude first", chip: "No model yet" },
        panel: {
          intro: "Your tutor runs on Claude. Choose how it signs in.",
          radios: [
            { name: "Claude Code login", checked: false },
            { name: "API key", checked: false },
          ],
          continue: { disabled: true },
          close: false,
        },
      });
    });

    it("should ignore Esc", async () => {
      // Given
      const { user } = await renderAt("/", { connection: { inUse: null, hasApiKey: false } });
      await screen.findByRole("region", { name: "Connect Claude" });

      // When
      await user.keyboard("{Escape}");

      // Then
      expect(settingsRegions()).toEqual(["Connect Claude"]);
    });
  });

  describe("given the API key in use", () => {
    it("should open the launcher with Settings closed", async () => {
      // Given
      await renderAt("/", { connection: { inUse: "api-key", hasApiKey: true } });

      // When
      await screen.findByPlaceholderText("A topic, a skill or a question");

      // Then
      expect({ launcher: launcherState(), regions: settingsRegions() }).toEqual({
        launcher: { disabled: false, placeholder: "A topic, a skill or a question", chip: null },
        regions: [],
      });
    });

    it("should open Settings from the app menu, with the API key in use", async () => {
      // Given
      const { emit } = await renderUnlocked();

      // When
      emit({ _tag: "SettingsToggleRequested" });

      // Then
      const panel = await screen.findByRole("region", { name: "Claude" });
      expect(panelState(panel)).toEqual({
        intro: "How your tutor signs in to Claude.",
        radios: [
          { name: "Claude Code login", checked: false },
          { name: "API key In use", checked: true },
        ],
        continue: null,
        close: true,
      });
    });

    it("should close Settings from the app menu", async () => {
      // Given
      const { emit } = await renderUnlocked();
      emit({ _tag: "SettingsToggleRequested" });
      await screen.findByRole("region", { name: "Claude" });

      // When
      emit({ _tag: "SettingsToggleRequested" });

      // Then
      expect(settingsRegions()).toEqual([]);
    });

    it("should close Settings on Esc", async () => {
      // Given
      const { user, emit } = await renderUnlocked();
      emit({ _tag: "SettingsToggleRequested" });
      await screen.findByRole("region", { name: "Claude" });

      // When
      await user.keyboard("{Escape}");

      // Then
      expect(settingsRegions()).toEqual([]);
    });

    it("should close Settings from its close button", async () => {
      // Given
      const { user, emit } = await renderUnlocked();
      emit({ _tag: "SettingsToggleRequested" });
      await screen.findByRole("region", { name: "Claude" });

      // When
      await user.click(screen.getByRole("button", { name: "Close" }));

      // Then
      expect(settingsRegions()).toEqual([]);
    });

    it("should ignore an app event it does not know", async () => {
      // Given
      const { emit } = await renderUnlocked();

      // When
      emit({ _tag: "SomethingElse" });

      // Then
      expect(settingsRegions()).toEqual([]);
    });
  });
});

type FakeConnection = ConstructorParameters<typeof Connection>[0];

async function renderAt(path: string, options: { connection?: FakeConnection } = {}) {
  const user = userEvent.setup();
  const runtime = ManagedRuntime.make(
    Layer.mergeAll(InMemoryConnectionRepository.layer, InMemoryServerEventRepository.layer),
  );
  if (options.connection !== undefined) {
    const connection = new Connection(options.connection);
    runtime.runSync(
      InMemoryConnectionRepository.InMemoryConnectionStore.use((store) =>
        Ref.set(store.connection, connection),
      ),
    );
  }
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    context: { runtime, queryClient: new QueryClient() },
  });
  render(<RouterProvider router={router} />);
  await screen.findByRole("heading", { name: "What do you want to learn?" });
  const events = runtime.runSync(
    InMemoryServerEventRepository.InMemoryServerEventStore.useSync((store) => store),
  );
  return {
    user,
    emit: (event: unknown) => act(() => events.emit("app", event)),
  };
}

async function renderUnlocked() {
  const rendered = await renderAt("/", { connection: { inUse: "api-key", hasApiKey: true } });
  await screen.findByPlaceholderText("A topic, a skill or a question");
  return rendered;
}

function launcherState() {
  const box = screen.getByRole("textbox", { name: "What do you want to learn?" });
  return {
    disabled: box.hasAttribute("disabled"),
    placeholder: box.getAttribute("placeholder"),
    chip: screen.queryByText("No model yet")?.textContent ?? null,
  };
}

// Each card's radio is named by its title, plus "In use" on the card in use.
const RADIO_NAMES = ["Claude Code login", "Claude Code login In use", "API key", "API key In use"];

function panelState(panel: HTMLElement) {
  const inPanel = within(panel);
  const continueButton = inPanel.queryByRole("button", { name: "Continue" });
  return {
    intro: inPanel.getByText(/^(Your tutor runs|How your tutor)/).textContent,
    radios: RADIO_NAMES.flatMap((name) => {
      const radio = inPanel.queryByRole("radio", { name });
      return radio === null
        ? []
        : [{ name, checked: radio.getAttribute("aria-checked") === "true" }];
    }),
    continue:
      continueButton === null ? null : { disabled: continueButton.hasAttribute("disabled") },
    close: inPanel.queryByRole("button", { name: "Close" }) !== null,
  };
}

function settingsRegions() {
  return ["Connect Claude", "Claude"].filter(
    (name) => screen.queryByRole("region", { name }) !== null,
  );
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
