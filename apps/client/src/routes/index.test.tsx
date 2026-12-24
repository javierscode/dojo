import { onlineManager } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as ManagedRuntime from "effect/ManagedRuntime";
import * as Ref from "effect/Ref";
import { afterEach, describe, expect, it } from "vitest";
import { createQueryClient } from "../application/contexts/app/query-client.context";
import { Connection } from "../domain/entities/connection.entity";
import * as InMemoryConnectionRepository from "../infrastructure/repositories/connection/in-memory-connection.repository";
import * as InMemoryServerEventRepository from "../infrastructure/repositories/server-event/in-memory-server-event.repository";
import { routeTree } from "../routeTree.gen";

const systemMatchMedia = window.matchMedia;

afterEach(() => {
  cleanup();
  onlineManager.setOnline(true);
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

    it("should ask for a key before checking it", async () => {
      // Given
      const { user } = await renderAt("/", { connection: { inUse: null, hasApiKey: false } });
      const panel = await screen.findByRole("region", { name: "Connect Claude" });

      // When
      await user.click(within(panel).getByRole("radio", { name: "API key" }));

      // Then
      const link = within(panel).getByRole("link", { name: /Get a key in the Anthropic Console/ });
      expect({
        checkKey: {
          disabled: within(panel)
            .getByRole("button", { name: "Check key" })
            .hasAttribute("disabled"),
        },
        link: { href: link.getAttribute("href"), target: link.getAttribute("target") },
      }).toEqual({
        checkKey: { disabled: true },
        link: { href: "https://console.anthropic.com/settings/keys", target: "_blank" },
      });
    });

    it("should enable Continue once the key works, keeping the launcher locked", async () => {
      // Given
      const { user } = await renderAt("/", {
        connection: { inUse: null, hasApiKey: false },
        workingApiKeys: ["sk-ant-good"],
      });
      const panel = await screen.findByRole("region", { name: "Connect Claude" });
      await user.click(within(panel).getByRole("radio", { name: "API key" }));

      // When
      await user.type(within(panel).getByPlaceholderText("sk-ant-…"), "sk-ant-good");
      await user.click(within(panel).getByRole("button", { name: "Check key" }));

      // Then
      await within(panel).findByText("The key works. Saved encrypted on this Mac.");
      expect({
        messages: panelMessages(panel),
        continue: panelState(panel).continue,
        launcher: launcherState().disabled,
      }).toEqual({
        messages: ["The key works. Saved encrypted on this Mac."],
        continue: { disabled: false },
        launcher: true,
      });
    });

    it("should unlock the launcher on Continue", async () => {
      // Given
      const { user } = await renderAt("/", {
        connection: { inUse: null, hasApiKey: false },
        workingApiKeys: ["sk-ant-good"],
      });
      const panel = await screen.findByRole("region", { name: "Connect Claude" });
      await user.click(within(panel).getByRole("radio", { name: "API key" }));
      await user.type(within(panel).getByPlaceholderText("sk-ant-…"), "sk-ant-good");
      await user.click(within(panel).getByRole("button", { name: "Check key" }));
      await within(panel).findByText("The key works. Saved encrypted on this Mac.");

      // When
      await user.click(within(panel).getByRole("button", { name: "Continue" }));

      // Then
      expect({ regions: settingsRegions(), launcher: launcherState() }).toEqual({
        regions: [],
        launcher: { disabled: false, placeholder: "A topic, a skill or a question", chip: null },
      });
    });

    it("should fail a key that does not work, keeping Continue disabled", async () => {
      // Given
      const { user } = await renderAt("/", {
        connection: { inUse: null, hasApiKey: false },
        workingApiKeys: ["sk-ant-good"],
      });
      const panel = await screen.findByRole("region", { name: "Connect Claude" });
      await user.click(within(panel).getByRole("radio", { name: "API key" }));

      // When
      await user.type(within(panel).getByPlaceholderText("sk-ant-…"), "sk-ant-bad");
      await user.click(within(panel).getByRole("button", { name: "Check key" }));

      // Then
      await within(panel).findByText("The key didn't work. Check it and try again.");
      expect({ messages: panelMessages(panel), continue: panelState(panel).continue }).toEqual({
        messages: ["The key didn't work. Check it and try again."],
        continue: { disabled: true },
      });
    });

    it("should find the Claude Code login and enable Continue, keeping the launcher locked", async () => {
      // Given
      const { user } = await renderAt("/", {
        connection: { inUse: null, hasApiKey: false },
        claudeCodeLogin: true,
      });
      const panel = await screen.findByRole("region", { name: "Connect Claude" });

      // When
      await user.click(within(panel).getByRole("radio", { name: "Claude Code login" }));

      // Then
      await within(panel).findByText(FOUND_LOGIN);
      expect({
        messages: panelMessages(panel),
        continue: panelState(panel).continue,
        launcher: launcherState().disabled,
      }).toEqual({
        messages: [FOUND_LOGIN],
        continue: { disabled: false },
        launcher: true,
      });
    });

    it("should unlock the launcher on Continue with the Claude Code login", async () => {
      // Given
      const { user } = await renderAt("/", {
        connection: { inUse: null, hasApiKey: false },
        claudeCodeLogin: true,
      });
      const panel = await screen.findByRole("region", { name: "Connect Claude" });
      await user.click(within(panel).getByRole("radio", { name: "Claude Code login" }));
      await within(panel).findByText(FOUND_LOGIN);

      // When
      await user.click(within(panel).getByRole("button", { name: "Continue" }));

      // Then
      expect({ regions: settingsRegions(), launcher: launcherState() }).toEqual({
        regions: [],
        launcher: { disabled: false, placeholder: "A topic, a skill or a question", chip: null },
      });
    });

    it("should say how to sign in when there is no Claude Code login, keeping Continue disabled", async () => {
      // Given
      const { user } = await renderAt("/", {
        connection: { inUse: null, hasApiKey: false },
        claudeCodeLogin: false,
      });
      const panel = await screen.findByRole("region", { name: "Connect Claude" });

      // When
      await user.click(within(panel).getByRole("radio", { name: "Claude Code login" }));

      // Then
      await within(panel).findByRole("button", { name: "Check again" });
      expect({ messages: panelMessages(panel), continue: panelState(panel).continue }).toEqual({
        messages: [NO_LOGIN],
        continue: { disabled: true },
      });
    });

    it("should find the Claude Code login on Check again once the learner signs in", async () => {
      // Given
      const { user, setClaudeCodeLogin } = await renderAt("/", {
        connection: { inUse: null, hasApiKey: false },
        claudeCodeLogin: false,
      });
      const panel = await screen.findByRole("region", { name: "Connect Claude" });
      await user.click(within(panel).getByRole("radio", { name: "Claude Code login" }));
      const checkAgain = await within(panel).findByRole("button", { name: "Check again" });
      setClaudeCodeLogin(true);

      // When
      await user.click(checkAgain);

      // Then
      await within(panel).findByText(FOUND_LOGIN);
      expect({ messages: panelMessages(panel), continue: panelState(panel).continue }).toEqual({
        messages: [FOUND_LOGIN],
        continue: { disabled: false },
      });
    });

    it("should keep the Claude Code login out of reach while a key is checked", async () => {
      // Given
      const { user, holdAnswers, releaseAnswers, storedConnection } = await renderAt("/", {
        connection: { inUse: null, hasApiKey: false },
        workingApiKeys: ["sk-ant-good"],
        claudeCodeLogin: true,
      });
      const panel = await screen.findByRole("region", { name: "Connect Claude" });
      await user.click(within(panel).getByRole("radio", { name: "API key" }));
      await user.type(within(panel).getByPlaceholderText("sk-ant-…"), "sk-ant-good");
      holdAnswers();
      await user.click(within(panel).getByRole("button", { name: "Check key" }));

      // When
      await user.click(within(panel).getByRole("radio", { name: "Claude Code login" }));
      releaseAnswers();

      // Then
      await within(panel).findByText("The key works. Saved encrypted on this Mac.");
      expect({
        messages: panelMessages(panel),
        radios: panelState(panel).radios,
        continue: panelState(panel).continue,
        inUse: storedConnection().inUse,
      }).toEqual({
        messages: ["The key works. Saved encrypted on this Mac."],
        radios: [
          { name: "Claude Code login", checked: false },
          { name: "API key", checked: true },
        ],
        continue: { disabled: false },
        inUse: "api-key",
      });
    });

    it("should keep the API key out of reach while looking for the Claude Code login", async () => {
      // Given
      const { user, holdAnswers, releaseAnswers, storedConnection } = await renderAt("/", {
        connection: { inUse: null, hasApiKey: false },
        claudeCodeLogin: true,
      });
      const panel = await screen.findByRole("region", { name: "Connect Claude" });
      holdAnswers();
      await user.click(within(panel).getByRole("radio", { name: "Claude Code login" }));

      // When
      await user.click(within(panel).getByRole("radio", { name: "API key" }));
      releaseAnswers();

      // Then
      await within(panel).findByText(FOUND_LOGIN);
      expect({
        messages: panelMessages(panel),
        radios: panelState(panel).radios,
        continue: panelState(panel).continue,
        inUse: storedConnection().inUse,
      }).toEqual({
        messages: [FOUND_LOGIN],
        radios: [
          { name: "Claude Code login", checked: true },
          { name: "API key", checked: false },
        ],
        continue: { disabled: false },
        inUse: "claude-code",
      });
    });
  });

  describe("given the system reports no network", () => {
    it("should still find the Claude Code login, since main answers over local IPC", async () => {
      // Given
      onlineManager.setOnline(false);
      const { user } = await renderAt("/", {
        connection: { inUse: null, hasApiKey: false },
        claudeCodeLogin: true,
      });
      const panel = await screen.findByRole("region", { name: "Connect Claude" });

      // When
      await user.click(within(panel).getByRole("radio", { name: "Claude Code login" }));

      // Then
      await within(panel).findByText(FOUND_LOGIN);
      expect({ messages: panelMessages(panel), continue: panelState(panel).continue }).toEqual({
        messages: [FOUND_LOGIN],
        continue: { disabled: false },
      });
    });
  });

  describe("given a stored connection Dojo cannot read", () => {
    it("should lock the launcher beside the first-run panel", async () => {
      // Given
      await renderAt("/", { connectionUnreadable: true });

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
  });

  describe("given the Claude Code login in use", () => {
    it("should switch to a key that works", async () => {
      // Given
      const { user, emit } = await renderAt("/", {
        connection: { inUse: "claude-code", hasApiKey: false },
        workingApiKeys: ["sk-ant-good"],
      });
      emit({ _tag: "SettingsToggleRequested" });
      const panel = await screen.findByRole("region", { name: "Claude" });
      await user.click(within(panel).getByRole("radio", { name: "API key" }));

      // When
      await user.type(within(panel).getByPlaceholderText("sk-ant-…"), "sk-ant-good");
      await user.click(within(panel).getByRole("button", { name: "Check key" }));

      // Then
      await within(panel).findByText(SWITCHED_TO_API_KEY);
      expect({ radios: panelState(panel).radios, messages: panelMessages(panel) }).toEqual({
        radios: [
          { name: "Claude Code login", checked: false },
          { name: "API key In use", checked: true },
        ],
        messages: ["The key works. Saved encrypted on this Mac.", SWITCHED_TO_API_KEY],
      });
    });

    it("should stay on the login when the key does not work", async () => {
      // Given
      const { user, emit } = await renderAt("/", {
        connection: { inUse: "claude-code", hasApiKey: false },
        workingApiKeys: ["sk-ant-good"],
      });
      emit({ _tag: "SettingsToggleRequested" });
      const panel = await screen.findByRole("region", { name: "Claude" });
      await user.click(within(panel).getByRole("radio", { name: "API key" }));

      // When
      await user.type(within(panel).getByPlaceholderText("sk-ant-…"), "sk-ant-bad");
      await user.click(within(panel).getByRole("button", { name: "Check key" }));

      // Then
      await within(panel).findByText("The key didn't work. Check it and try again.");
      expect({ radios: panelState(panel).radios, messages: panelMessages(panel) }).toEqual({
        radios: [
          { name: "Claude Code login In use", checked: false },
          { name: "API key", checked: true },
        ],
        messages: ["The key didn't work. Check it and try again."],
      });
    });
  });

  describe("given the Claude Code login in use and a key stored", () => {
    it("should re-check the stored key and switch to it when API key is chosen", async () => {
      // Given
      const { user, emit } = await renderAt("/", {
        connection: { inUse: "claude-code", hasApiKey: true },
      });
      emit({ _tag: "SettingsToggleRequested" });
      const panel = await screen.findByRole("region", { name: "Claude" });

      // When
      await user.click(within(panel).getByRole("radio", { name: "API key" }));

      // Then
      await within(panel).findByText(SWITCHED_TO_API_KEY);
      expect({ radios: panelState(panel).radios, messages: panelMessages(panel) }).toEqual({
        radios: [
          { name: "Claude Code login", checked: false },
          { name: "API key In use", checked: true },
        ],
        messages: ["The key works. Saved encrypted on this Mac.", SWITCHED_TO_API_KEY],
      });
    });
  });

  describe("given the API key in use", () => {
    it("should switch to the Claude Code login once it is found", async () => {
      // Given
      const { user, emit } = await renderAt("/", {
        connection: { inUse: "api-key", hasApiKey: true },
        claudeCodeLogin: true,
      });
      emit({ _tag: "SettingsToggleRequested" });
      const panel = await screen.findByRole("region", { name: "Claude" });

      // When
      await user.click(within(panel).getByRole("radio", { name: "Claude Code login" }));

      // Then
      await within(panel).findByText(SWITCHED_TO_LOGIN);
      expect({ radios: panelState(panel).radios, messages: panelMessages(panel) }).toEqual({
        radios: [
          { name: "Claude Code login In use", checked: true },
          { name: "API key", checked: false },
        ],
        messages: [FOUND_LOGIN, SWITCHED_TO_LOGIN],
      });
    });

    it("should stay on the API key when there is no Claude Code login", async () => {
      // Given
      const { user, emit } = await renderAt("/", {
        connection: { inUse: "api-key", hasApiKey: true },
        claudeCodeLogin: false,
      });
      emit({ _tag: "SettingsToggleRequested" });
      const panel = await screen.findByRole("region", { name: "Claude" });

      // When
      await user.click(within(panel).getByRole("radio", { name: "Claude Code login" }));

      // Then
      await within(panel).findByRole("button", { name: "Check again" });
      expect({ radios: panelState(panel).radios, messages: panelMessages(panel) }).toEqual({
        radios: [
          { name: "Claude Code login", checked: true },
          { name: "API key In use", checked: false },
        ],
        messages: [NO_LOGIN],
      });
    });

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

async function renderAt(
  path: string,
  options: {
    connection?: FakeConnection;
    workingApiKeys?: ReadonlyArray<string>;
    claudeCodeLogin?: boolean;
    connectionUnreadable?: boolean;
  } = {},
) {
  const user = userEvent.setup();
  const { connection, workingApiKeys = [], claudeCodeLogin = false } = options;
  const runtime = ManagedRuntime.make(
    Layer.mergeAll(
      InMemoryConnectionRepository.layer,
      InMemoryServerEventRepository.layer,
      // Provided last, so it replaces the working repository while the store stays seedable.
      options.connectionUnreadable === true
        ? InMemoryConnectionRepository.layerFailing
        : Layer.empty,
    ),
  );
  runtime.runSync(
    InMemoryConnectionRepository.InMemoryConnectionStore.use((store) =>
      Effect.all([
        connection === undefined
          ? Effect.void
          : Ref.set(store.connection, new Connection(connection)),
        Ref.set(store.workingApiKeys, workingApiKeys),
        Ref.set(store.claudeCodeLogin, claudeCodeLogin),
      ]),
    ),
  );
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    context: { runtime, queryClient: createQueryClient() },
  });
  render(<RouterProvider router={router} />);
  await screen.findByRole("heading", { name: "What do you want to learn?" });
  const events = runtime.runSync(
    InMemoryServerEventRepository.InMemoryServerEventStore.useSync((store) => store),
  );
  return {
    user,
    emit: (event: unknown) => act(() => events.emit("app", event)),
    setClaudeCodeLogin: (found: boolean) =>
      runtime.runSync(
        InMemoryConnectionRepository.InMemoryConnectionStore.use((store) =>
          Ref.set(store.claudeCodeLogin, found),
        ),
      ),
    holdAnswers: () =>
      runtime.runSync(
        InMemoryConnectionRepository.InMemoryConnectionStore.use((store) => store.answers.close),
      ),
    releaseAnswers: () =>
      act(() => {
        runtime.runSync(
          InMemoryConnectionRepository.InMemoryConnectionStore.use((store) => store.answers.open),
        );
      }),
    storedConnection: () =>
      runtime.runSync(
        InMemoryConnectionRepository.InMemoryConnectionStore.use((store) =>
          Ref.get(store.connection),
        ),
      ),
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

const SWITCHED_TO_API_KEY = "Switched to your API key. Your tutor uses it from its next turn.";

const SWITCHED_TO_LOGIN =
  "Switched to your Claude Code login. Your tutor uses it from its next turn.";

const FOUND_LOGIN = "Found on this Mac";

const NO_LOGIN =
  "No Claude Code login on this Mac. Open Terminal, run claude and sign in, then check again.";

const PANEL_MESSAGES = [
  "The key works. Saved encrypted on this Mac.",
  "The key didn't work. Check it and try again.",
  FOUND_LOGIN,
  NO_LOGIN,
  SWITCHED_TO_API_KEY,
  SWITCHED_TO_LOGIN,
];

// A message may set part of its text in code, so it is matched on its element's whole text.
function panelMessages(panel: HTMLElement) {
  return PANEL_MESSAGES.filter(
    (message) =>
      within(panel).queryAllByText((_, element) => element?.textContent === message).length > 0,
  );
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
