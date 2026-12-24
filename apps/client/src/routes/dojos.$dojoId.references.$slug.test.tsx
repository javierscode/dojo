import { DojoId, ReferenceSlug, Seq } from "@dojo/api-schema";
import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
  markdown: "Before borrowing, [see](../reference/borrowing.md) the rules.",
};

const BORROWING: Reference = {
  kind: "valid",
  slug: ReferenceSlug.make("borrowing"),
  title: "Reglas de préstamo",
  markdown: "Muchas `&T` o una `&mut T`.",
};

describe("ReferencePage", () => {
  describe("given a reference that meets its contract", () => {
    it("should read its title and Markdown, ending with the note", async () => {
      // Given
      renderAt(`/dojos/${RUST}/references/borrowing/`, { references: [BORROWING] });

      // When
      await screen.findByRole("heading", { level: 1, name: "Reglas de préstamo" });

      // Then
      const main = screen.getByRole("main");
      expect({
        code: [...main.querySelectorAll("code")].map((code) => code.textContent),
        endsWithNote: main.textContent?.endsWith(NOTE) ?? false,
      }).toEqual({ code: ["&T", "&mut T"], endsWithNote: true });
    });
  });

  describe("given a relative link to another reference", () => {
    it("should open that reference in the reader", async () => {
      // Given
      const { user, path } = renderAt(`/dojos/${RUST}/references/ownership/`, {
        references: [OWNERSHIP, BORROWING],
      });
      const link = await screen.findByRole("link", { name: "see" });

      // When
      await user.click(link);

      // Then
      await screen.findByRole("heading", { level: 1, name: "Reglas de préstamo" });
      expect(path()).toEqual(`/dojos/${RUST}/references/borrowing/`);
    });
  });

  describe.each([
    ["by its file name", "borrowing.md"],
    ["from its own folder", "./borrowing.md"],
    ["with an anchor", "../reference/borrowing.md#moves"],
  ])("given a link to another reference %s", (_, href) => {
    it("should open that reference in the reader", async () => {
      // Given
      const { user, path } = renderAt(`/dojos/${RUST}/references/ownership/`, {
        references: [
          { ...OWNERSHIP, markdown: `Before borrowing, [see](${href}) the rules.` },
          BORROWING,
        ],
      });
      const link = await screen.findByRole("link", { name: "see" });

      // When
      await user.click(link);

      // Then
      await screen.findByRole("heading", { level: 1, name: "Reglas de préstamo" });
      expect(path()).toEqual(`/dojos/${RUST}/references/borrowing/`);
    });
  });

  describe("given a reference that breaks its contract", () => {
    it("should show it as Markdown under its slug", async () => {
      // Given
      renderAt(`/dojos/${RUST}/references/glossary/`, {
        references: [
          { kind: "raw", slug: ReferenceSlug.make("glossary"), markdown: "Some **terms**." },
        ],
      });

      // When
      await screen.findByRole("heading", { level: 1, name: "glossary" });

      // Then
      expect(screen.getByRole("main").querySelector("strong")?.textContent).toEqual("terms");
    });
  });

  describe.each([
    ["no reference has", "borrowing"],
    ["is not a slug", "Ownership"],
  ])("given a slug that %s", (_, slug) => {
    it("should say the reference doesn't exist yet, with the link back", async () => {
      // Given
      const { user, path } = renderAt(`/dojos/${RUST}/references/${slug}/`, {
        references: [OWNERSHIP],
      });
      await screen.findByText("This reference doesn't exist yet.");

      // When
      await user.click(within(screen.getByRole("main")).getByRole("link", { name: "References" }));

      // Then
      await waitFor(() => expect(path()).toEqual(`/dojos/${RUST}/references/`));
    });
  });

  describe("given a reference open, with text selected in it", () => {
    it("should name the reference on hovering the passage's token", async () => {
      // Given
      const { user } = renderAt(`/dojos/${RUST}/references/ownership/`, {
        references: [OWNERSHIP],
      });
      await screen.findByRole("heading", { level: 1, name: "Ownership cheat sheet" });
      await focusedComposer();
      select("the rules");
      await user.keyboard("{Meta>}l{/Meta}");

      // When
      await user.hover(await composerToken(0));

      // Then
      expect((await tooltip()).textContent).toEqual("Reference: Ownership cheat sheet: the rules");
    });

    it("should send the passage tagged with the reference", async () => {
      // Given
      const { user, sent } = renderAt(`/dojos/${RUST}/references/ownership/`, {
        references: [OWNERSHIP],
      });
      await screen.findByRole("heading", { level: 1, name: "Ownership cheat sheet" });
      await focusedComposer();
      select("the rules");
      await user.keyboard("{Meta>}l{/Meta}");
      await composerToken(0);

      // When
      await user.keyboard("{Enter}");

      // Then
      await waitFor(() => expect(sent()).toHaveLength(1));
      expect(sent()).toEqual([
        {
          dojoId: RUST,
          message: [
            {
              _tag: "Passage",
              text: "the rules",
              source: {
                _tag: "View",
                view: "reference",
                slug: "ownership",
                title: "Ownership cheat sheet",
              },
            },
          ],
        },
      ]);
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
  return {
    user,
    path: () => router.state.location.pathname,
    sent: () =>
      runtime.runSync(
        InMemorySessionRepository.InMemorySessionStore.use((store) => Ref.get(store.sent)),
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
