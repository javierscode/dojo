import { DojoId, ReferenceSlug, Seq } from "@dojo/api-schema";
import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as ManagedRuntime from "effect/ManagedRuntime";
import * as Ref from "effect/Ref";
import { afterEach, describe, expect, it } from "vitest";
import { Connection } from "../domain/entities/connection.entity";
import { Dojo } from "../domain/entities/dojo.entity";
import type { Reference } from "../domain/entities/reference.entity";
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
  "Your tutor keeps your references up to date. To change something, select it and ask in the chat.";

const OWNERSHIP: Reference = {
  kind: "valid",
  slug: ReferenceSlug.make("ownership"),
  title: "Ownership cheat sheet",
  markdown: "Who **owns** each value.",
};

const GLOSSARY: Reference = {
  kind: "raw",
  slug: ReferenceSlug.make("glossary"),
  markdown: "Some terms.",
};

describe("ReferencesPage", () => {
  describe("given references", () => {
    it("should list them by title, or by slug when one has none, ending with the note", async () => {
      // Given
      renderAt(`/dojos/${RUST}/references/`, { references: [GLOSSARY, OWNERSHIP] });

      // When
      await screen.findByRole("heading", { level: 1, name: "References" });

      // Then
      const main = screen.getByRole("main");
      expect({
        listed: within(main)
          .getAllByRole("link")
          .map((link) => link.textContent),
        endsWithNote: main.textContent?.endsWith(NOTE) ?? false,
      }).toEqual({ listed: ["glossary", "Ownership cheat sheet"], endsWithNote: true });
    });

    it("should open one in the reader, with a link back to the list", async () => {
      // Given
      const { user, path } = renderAt(`/dojos/${RUST}/references/`, {
        references: [GLOSSARY, OWNERSHIP],
      });
      const link = await within(await screen.findByRole("main")).findByRole("link", {
        name: "Ownership cheat sheet",
      });

      // When
      await user.click(link);

      // Then
      await screen.findByRole("heading", { level: 1, name: "Ownership cheat sheet" });
      const main = screen.getByRole("main");
      expect({
        path: path(),
        markdown: main.querySelector("strong")?.textContent ?? null,
        back: within(main).getByRole("link", { name: "References" }).getAttribute("href"),
      }).toEqual({
        path: `/dojos/${RUST}/references/ownership/`,
        markdown: "owns",
        back: `/dojos/${RUST}/references/`,
      });
    });
  });

  describe("given no references yet", () => {
    it("should say so", async () => {
      // Given
      renderAt(`/dojos/${RUST}/references/`, { references: [] });

      // When
      await screen.findByRole("heading", { level: 1, name: "References" });

      // Then
      expect(
        within(screen.getByRole("main")).queryByText(
          "Your tutor hasn't written any references yet.",
        ),
      ).not.toBeNull();
    });
  });
});

function renderAt(
  path: string,
  main: { references: ReadonlyArray<Exclude<Reference, { kind: "missing" }>> },
) {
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
            phase: "studying",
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
          Ref.set(store.references, new Map([[RUST, main.references]])),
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
  return { user, path: () => router.state.location.pathname };
}
