import { DojoId, Seq } from "@dojo/api-schema";
import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as ManagedRuntime from "effect/ManagedRuntime";
import * as Ref from "effect/Ref";
import { afterEach, describe, expect, it } from "vitest";
import { Connection } from "../domain/entities/connection.entity";
import { Dojo } from "../domain/entities/dojo.entity";
import type { Resources } from "../domain/entities/resources.entity";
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
  "Your tutor keeps your resources up to date. To change something, select it and ask in the chat.";

const RESOURCES: Resources = {
  kind: "valid",
  toLearnFrom: [
    {
      title: "The Rust Book, ch. 4–10",
      url: "https://doc.rust-lang.org/book/",
      primary: true,
      note: "why it is here and how to use it.",
    },
  ],
  peopleToAsk: [
    {
      title: "Rust Embedded on Matrix",
      url: "https://matrix.to/#/#rust-embedded:matrix.org",
      primary: false,
      note: "…",
    },
  ],
  peopleToAskNote: "",
  stillMissing: "A paragraph on what the tutor couldn't find yet.",
};

describe("ResourcesPage", () => {
  describe("given resources that meet their contract", () => {
    it("should read grouped, with the primary source labelled and what is still missing", async () => {
      // Given
      renderAt(`/dojos/${RUST}/resources/`, { resources: RESOURCES });

      // When
      await screen.findByRole("heading", { level: 1, name: "Resources" });

      // Then
      expect(resourcesState()).toEqual({
        subheading: "2 sources your tutor has vetted",
        groups: {
          "To learn from": ["The Rust Book, ch. 4–10"],
          "People to ask": ["Rust Embedded on Matrix"],
        },
        primary: ["The Rust Book, ch. 4–10"],
        stillMissing: "Still missing. A paragraph on what the tutor couldn't find yet.",
        endsWithNote: true,
      });
    });

    it("should open a source in the system browser, leaving the window where it is", async () => {
      // Given
      const { user, opened } = renderAt(`/dojos/${RUST}/resources/`, { resources: RESOURCES });
      const link = await screen.findByRole("link", { name: "The Rust Book, ch. 4–10" });
      const before = window.location.href;

      // When
      await user.click(link);

      // Then
      await waitFor(() =>
        expect({ opened: opened(), location: window.location.href }).toEqual({
          opened: ["https://doc.rust-lang.org/book/"],
          location: before,
        }),
      );
    });
  });

  describe("given People to ask saying why there is no one to ask", () => {
    it("should show the group with what the tutor said, and no sources", async () => {
      // Given
      renderAt(`/dojos/${RUST}/resources/`, {
        resources: {
          ...RESOURCES,
          peopleToAsk: [],
          peopleToAskNote: "You'd rather work **alone** for now.",
        },
      });

      // When
      const group = await screen.findByRole("region", { name: "People to ask" });

      // Then
      expect({
        text: group.textContent,
        sources: within(group).queryAllByRole("listitem").length,
      }).toEqual({ text: "People to askYou'd rather work alone for now.", sources: 0 });
    });
  });

  describe("given People to ask with prose beside its sources", () => {
    it("should show the prose under the heading, then the sources", async () => {
      // Given
      renderAt(`/dojos/${RUST}/resources/`, {
        resources: { ...RESOURCES, peopleToAskNote: "Ask in English." },
      });

      // When
      const group = await screen.findByRole("region", { name: "People to ask" });

      // Then
      expect([...group.querySelectorAll("h2, p, a")].map((node) => node.textContent)).toEqual([
        "People to ask",
        "Ask in English.",
        "Rust Embedded on Matrix",
        "…",
      ]);
    });
  });

  describe("given resources that break their contract", () => {
    it("should show them as Markdown, with the same note", async () => {
      // Given
      renderAt(`/dojos/${RUST}/resources/`, {
        resources: { kind: "raw", markdown: "# Draft\nSome links" },
      });

      // When
      await screen.findByRole("heading", { name: "Draft" });

      // Then
      expect(readingOrder()).toEqual(["Resources", "Draft", "Some links", NOTE]);
    });
  });
});

// The page's headings, paragraphs and list items, in the order they read.
function readingOrder() {
  const main = screen.getByRole("main");
  return [...main.querySelectorAll("h1, h2, h3, p, li")].map((node) => node.textContent);
}

// The sub-heading, each group's sources, the ones labelled primary, the gaps, and the ending.
function resourcesState() {
  const main = screen.getByRole("main");
  const heading = within(main).getByRole("heading", { level: 1 });
  const links = (container: HTMLElement) =>
    within(container)
      .queryAllByRole("link")
      .map((link) => link.textContent);
  return {
    subheading: heading.nextElementSibling?.textContent ?? null,
    groups: Object.fromEntries(
      within(main)
        .getAllByRole("region")
        .map((group) => [
          within(group).getByRole("heading", { level: 2 }).textContent,
          links(group),
        ]),
    ),
    primary: within(main)
      .getAllByRole("listitem")
      .filter((item) => within(item).queryByText("Primary source") !== null)
      .flatMap(links),
    stillMissing: within(main).getByRole("note").textContent,
    endsWithNote: main.textContent?.endsWith(NOTE) ?? false,
  };
}

function renderAt(path: string, main: { resources: Resources }) {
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
          new Dojo({
            id: RUST,
            name: "Rust para firmware en ESP32",
            phase: "planning",
            turn: "learner",
          }),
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
        Effect.all([
          Ref.set(
            store.missions,
            new Map([
              [
                RUST,
                {
                  kind: "valid",
                  name: "Rust para firmware en ESP32",
                  why: "Quiero llevar mi firmware de C a Rust.",
                  successLooksLike: ["Un blinky."],
                  constraints: ["5 horas por semana."],
                  outOfScope: ["Bluetooth."],
                },
              ],
            ]),
          ),
          Ref.set(store.resources, new Map([[RUST, main.resources]])),
        ]),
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
  return {
    user,
    opened: () =>
      runtime.runSync(
        InMemoryExternalLinkRepository.InMemoryExternalLinkStore.use((store) =>
          Ref.get(store.opened),
        ),
      ),
  };
}
