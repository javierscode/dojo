import type * as Api from "@dojo/api-schema";
import { DojoId, Seq } from "@dojo/api-schema";
import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as ManagedRuntime from "effect/ManagedRuntime";
import * as Ref from "effect/Ref";
import { afterEach, describe, expect, it } from "vitest";
import { Connection } from "../domain/entities/connection.entity";
import { Dojo } from "../domain/entities/dojo.entity";
import type { Mission, ValidMission } from "../domain/entities/mission.entity";
import { Transcript } from "../domain/entities/transcript.entity";
import * as InMemoryConnectionRepository from "../infrastructure/repositories/connection/in-memory-connection.repository";
import * as InMemoryDojoRepository from "../infrastructure/repositories/dojo/in-memory-dojo.repository";
import * as InMemoryExternalLinkRepository from "../infrastructure/repositories/external-link/in-memory-external-link.repository";
import * as InMemoryFilesRepository from "../infrastructure/repositories/files/in-memory-files.repository";
import * as InMemoryLessonRepository from "../infrastructure/repositories/lesson/in-memory-lesson.repository";
import * as InMemoryServerEventRepository from "../infrastructure/repositories/server-event/in-memory-server-event.repository";
import * as InMemorySessionRepository from "../infrastructure/repositories/session/in-memory-session.repository";
import { routeTree } from "../routeTree.gen";

afterEach(cleanup);

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

const NOTE =
  "Your tutor keeps your mission up to date. To change something, select it and ask in the chat.";

describe("MissionPage", () => {
  describe("given a mission that meets its contract", () => {
    it("should read as a document, ending with the read-only note", async () => {
      // Given
      renderAt(`/dojos/${RUST}/mission/`, {
        mission: {
          kind: "valid",
          name: "Rust para firmware en ESP32",
          why: "Quiero llevar mi firmware de C a Rust.",
          successLooksLike: ["Un blinky.", "Un sensor por I2C."],
          constraints: ["5 horas por semana."],
          outOfScope: ["Bluetooth."],
        },
      });

      // When
      await screen.findByRole("heading", { level: 1, name: "Mission" });

      // Then
      expect(readingOrder()).toEqual([
        "Mission",
        "Quiero llevar mi firmware de C a Rust.",
        "Success looks like",
        "Un blinky.",
        "Un sensor por I2C.",
        "Constraints",
        "5 horas por semana.",
        "Out of scope",
        "Bluetooth.",
        NOTE,
      ]);
    });

    it("should open a web link in the system browser, leaving the window where it is", async () => {
      // Given
      const { user, opened } = renderAt(`/dojos/${RUST}/mission/`, {
        mission: {
          kind: "valid",
          name: "Rust para firmware en ESP32",
          why: "Quiero llevar mi firmware a [Rust](https://www.rust-lang.org/).",
          successLooksLike: ["Un blinky."],
          constraints: ["5 horas por semana."],
          outOfScope: ["Bluetooth."],
        },
      });
      const link = await screen.findByRole("link", { name: "Rust" });
      const before = window.location.href;

      // When
      await user.click(link);

      // Then
      await waitFor(() =>
        expect({ opened: opened(), location: window.location.href }).toEqual({
          opened: ["https://www.rust-lang.org/"],
          location: before,
        }),
      );
    });
  });

  describe("given a mission whose link is no web URL main would open", () => {
    it.each(["https:www.rust-lang.org", "file:///Users/me/notes.md"])(
      "should show the link to %s as its text",
      async (url) => {
        // Given
        renderAt(`/dojos/${RUST}/mission/`, {
          mission: {
            kind: "valid",
            name: "Rust para firmware en ESP32",
            why: `Quiero llevar mi firmware a [Rust](${url}).`,
            successLooksLike: ["Un blinky."],
            constraints: ["5 horas por semana."],
            outOfScope: ["Bluetooth."],
          },
        });

        // When
        await screen.findByText(/Quiero llevar mi firmware a/);

        // Then
        expect(screen.queryByRole("link", { name: "Rust" })).toEqual(null);
      },
    );
  });

  describe("given a mission that breaks its contract", () => {
    it("should show it as Markdown, with the same note", async () => {
      // Given
      renderAt(`/dojos/${RUST}/mission/`, {
        mission: { kind: "raw", markdown: "# Draft\nSome text" },
      });

      // When
      await screen.findByRole("heading", { name: "Draft" });

      // Then
      expect(readingOrder()).toEqual(["Mission", "Draft", "Some text", NOTE]);
    });
  });

  describe("given the mission open, with text selected in it", () => {
    it("should name the Mission on hovering the passage's token", async () => {
      // Given
      const { user } = renderAt(`/dojos/${RUST}/mission/`, { mission: VALID });
      await screen.findByRole("heading", { level: 1, name: "Mission" });
      await focusedComposer();
      select(SENSOR);
      await user.keyboard("{Meta>}l{/Meta}");

      // When
      await user.hover(await composerToken(0));

      // Then
      expect((await tooltip()).textContent).toEqual(`Mission: ${SENSOR}`);
    });

    it("should show the tutor's rewrite once, untinted, while the passage waits in the composer", async () => {
      // Given
      const { user, setMission, emit } = renderAt(`/dojos/${RUST}/mission/`, { mission: VALID });
      await screen.findByRole("heading", { level: 1, name: "Mission" });
      await focusedComposer();
      select("sensor por");
      await user.keyboard("{Meta>}l{/Meta}");
      await composerToken(0);

      // When
      setMission({ ...VALID, successLooksLike: ["Un blinky.", "Dos sensores por SPI."] });
      emit({ _tag: "DojoFileChanged", dojoId: RUST, seq: Seq.make(2), file: "mission" });

      // Then
      await waitFor(() =>
        expect({ items: listItems(), tinted: tinted() }).toEqual({
          items: ["Un blinky.", "Dos sensores por SPI.", "5 horas por semana.", "Bluetooth."],
          tinted: [],
        }),
      );
    });

    it("should send the passage tagged as the Mission's", async () => {
      // Given
      const { user, sent } = renderAt(`/dojos/${RUST}/mission/`, { mission: VALID });
      await screen.findByRole("heading", { level: 1, name: "Mission" });
      await focusedComposer();
      select(SENSOR);
      await user.keyboard("{Meta>}l{/Meta}");
      await composerToken(0);

      // When
      await user.keyboard("{Enter}");

      // Then
      await waitFor(() => expect(sent()).toHaveLength(1));
      expect(sent()).toEqual([
        {
          dojoId: RUST,
          message: [{ _tag: "Passage", text: SENSOR, source: { _tag: "View", view: "mission" } }],
        },
      ]);
    });
  });
});

const SENSOR = "Un sensor por I2C.";

const VALID: ValidMission = {
  kind: "valid",
  name: "Rust para firmware en ESP32",
  why: "Quiero llevar mi firmware de C a Rust.",
  successLooksLike: ["Un blinky.", SENSOR],
  constraints: ["5 horas por semana."],
  outOfScope: ["Bluetooth."],
};

// The page's headings, paragraphs and list items, in the order they read.
function readingOrder() {
  const main = screen.getByRole("main");
  return [...main.querySelectorAll("h1, h2, h3, p, li")].map((node) => node.textContent);
}

function listItems() {
  return [...screen.getByRole("main").querySelectorAll("li")].map((item) => item.textContent);
}

// The text each tint paints. One whose text the page replaced paints nothing: a browser collapses
// it, and happy-dom, which keeps no range live, leaves it on the removed nodes.
function tinted() {
  return [...(CSS.highlights.get("passage-pending") ?? [])]
    .filter((range) => range.startContainer.isConnected && range.endContainer.isConnected)
    .map(String)
    .filter((text) => text !== "");
}

function renderAt(path: string, main: { mission: Mission }) {
  const runtime = ManagedRuntime.make(
    Layer.mergeAll(
      InMemoryConnectionRepository.layer,
      InMemoryDojoRepository.layer,
      InMemorySessionRepository.layer,
      InMemoryServerEventRepository.layer,
      InMemoryFilesRepository.layer,
      InMemoryLessonRepository.layer,
      InMemoryExternalLinkRepository.layer,
    ),
  );
  runtime.runSync(
    Effect.all([
      InMemoryConnectionRepository.InMemoryConnectionStore.use((store) =>
        Ref.set(store.connection, new Connection({ inUse: "claude-code", hasApiKey: false })),
      ),
      InMemoryDojoRepository.InMemoryDojoStore.use((store) =>
        Ref.set(store.dojos, [
          new Dojo({ id: RUST, name: "Rust para firmware", phase: "planning", turn: "learner" }),
        ]),
      ),
      InMemorySessionRepository.InMemorySessionStore.use((store) =>
        Ref.set(
          store.transcripts,
          new Map([
            [RUST, new Transcript({ seq: Seq.make(1), turn: "learner", items: [], queued: [] })],
          ]),
        ),
      ),
      InMemoryFilesRepository.InMemoryFilesStore.use((store) =>
        Ref.set(store.missions, new Map([[RUST, main.mission]])),
      ),
    ]),
  );
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    trailingSlash: "always",
    context: { runtime, queryClient: new QueryClient() },
  });
  const user = userEvent.setup();
  render(<RouterProvider router={router} />);
  const events = runtime.runSync(InMemoryServerEventRepository.InMemoryServerEventStore);
  return {
    user,
    setMission: (mission: Mission) =>
      runtime.runSync(
        InMemoryFilesRepository.InMemoryFilesStore.use((store) =>
          Ref.set(store.missions, new Map([[RUST, mission]])),
        ),
      ),
    emit: (event: Api.DojoEventDto) => act(() => events.emit("dojo", event)),
    sent: () =>
      runtime.runSync(
        InMemorySessionRepository.InMemorySessionStore.use((store) => Ref.get(store.sent)),
      ),
    opened: () =>
      runtime.runSync(
        InMemoryExternalLinkRepository.InMemoryExternalLinkStore.use((store) =>
          Ref.get(store.opened),
        ),
      ),
  };
}

// Selects `text` in the page as a drag would, across the elements it spans, and lets go.
function select(text: string) {
  const main = screen.getByRole("main");
  const nodes: Array<Text> = [];
  const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);
  const whole = nodes.map((node) => node.data).join("");
  const start = whole.indexOf(text);
  if (start === -1) throw new Error(`The page doesn't say "${text}"`);
  const range = document.createRange();
  let offset = 0;
  for (const node of nodes) {
    const end = offset + node.data.length;
    if (start >= offset && start < end) range.setStart(node, start - offset);
    if (start + text.length > offset && start + text.length <= end)
      range.setEnd(node, start + text.length - offset);
    offset = end;
  }
  const selection = document.getSelection() as Selection;
  selection.removeAllRanges();
  selection.addRange(range);
  fireEvent.mouseUp(range.startContainer.parentElement as HTMLElement);
}

// The composer takes focus on its own, and typing before then would land outside its text.
async function focusedComposer() {
  const composer = await screen.findByRole("textbox", { name: "Message your tutor" });
  await waitFor(() => expect(document.activeElement).toBe(composer));
  return composer;
}

function composerToken(index: number) {
  return waitFor(() => {
    const tokens = screen
      .getByRole("textbox", { name: "Message your tutor" })
      .querySelectorAll<HTMLElement>('[data-slot="passage-token"]');
    expect(tokens.length).toBeGreaterThan(index);
    return tokens[index] as HTMLElement;
  });
}

// Base UI gives a tooltip no role, so it is found by the slot its content carries.
function tooltip() {
  return waitFor(() => {
    const content = document.querySelector<HTMLElement>('[data-slot="tooltip-content"]');
    expect(content).not.toBeNull();
    return content as HTMLElement;
  });
}
