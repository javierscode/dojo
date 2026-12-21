import { DojoId, Seq } from "@dojo/api-schema";
import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as ManagedRuntime from "effect/ManagedRuntime";
import * as Ref from "effect/Ref";
import { afterEach, describe, expect, it } from "vitest";
import { Connection } from "../domain/entities/connection.entity";
import { Dojo } from "../domain/entities/dojo.entity";
import type { Mission } from "../domain/entities/mission.entity";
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
});

// The page's headings, paragraphs and list items, in the order they read.
function readingOrder() {
  const main = screen.getByRole("main");
  return [...main.querySelectorAll("h1, h2, h3, p, li")].map((node) => node.textContent);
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
