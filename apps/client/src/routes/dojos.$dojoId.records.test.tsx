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
import type {
  LearningRecord,
  ValidLearningRecord,
} from "../domain/entities/learning-record.entity";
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
  "Your tutor keeps your learning records up to date. To change something, select it and ask in the chat.";

// 3 understood, 2 corrected, 2 already known and 1 change of mission; 7 supersedes 5.
const RECORDS: ReadonlyArray<LearningRecord> = [
  record(8, "understood", 3, "Distingue mover de prestar"),
  record(7, "corrected", 2, "Asignar un String no lo copia"),
  record(6, "understood", 2, "Pila y heap"),
  { ...record(5, "corrected", 1, "Confundía &str con String"), supersededBy: 7 },
  record(4, "mission", null, "La misión pasa a firmware en ESP32"),
  record(3, "prior", null, "Domina punteros y malloc en C"),
  record(2, "prior", null, "Programa en TypeScript a diario"),
  record(1, "understood", 1, "Qué es un owner"),
];

// Lesson 1 added 7 and 8.
const BY_LESSON: ReadonlyArray<LearningRecord> = [
  record(8, "understood", 1, "Distingue mover de prestar"),
  record(7, "corrected", 1, "Asignar un String no lo copia"),
  record(6, "understood", 2, "Pila y heap"),
  record(3, "prior", null, "Domina punteros y malloc en C"),
];

describe("RecordsPage", () => {
  describe("given eight learning records", () => {
    it("should offer a chip per kind, with its count, and All pressed", async () => {
      // Given
      renderAt(`/dojos/${RUST}/records/`, { records: RECORDS });

      // When
      await screen.findByRole("heading", { level: 1, name: "Learning records" });

      // Then
      expect({ chips: chips(), cards: cardTitles().length }).toEqual({
        chips: [
          ["All 8", true],
          ["Understood 3", false],
          ["Corrected 2", false],
          ["Already knew 2", false],
          ["Mission changed 1", false],
        ],
        cards: 8,
      });
    });

    it("should leave only the cards of the kind whose chip is clicked", async () => {
      // Given
      const { user } = renderAt(`/dojos/${RUST}/records/`, { records: RECORDS });
      const corrected = await screen.findByRole("button", { name: "Corrected 2" });

      // When
      await user.click(corrected);

      // Then
      expect({ pressed: corrected.getAttribute("aria-pressed"), cards: cardTitles() }).toEqual({
        pressed: "true",
        cards: ["Asignar un String no lo copia", "Confundía &str con String"],
      });
    });

    it("should show each card's number, kind and lesson", async () => {
      // Given
      renderAt(`/dojos/${RUST}/records/`, { records: RECORDS });

      // When
      const card = await screen.findByRole("article", { name: "Asignar un String no lo copia" });

      // Then
      expect(
        ["0007", "Corrected", "Lesson 2"].filter((text) => within(card).queryByText(text) !== null),
      ).toEqual(["0007", "Corrected", "Lesson 2"]);
    });

    it("should strike through a superseded record and point to the one that replaced it", async () => {
      // Given
      renderAt(`/dojos/${RUST}/records/`, { records: RECORDS });

      // When
      const card = await screen.findByRole("article", { name: "Confundía &str con String" });

      // Then
      expect({
        struck: card.querySelector("s")?.textContent ?? null,
        replacedBy: within(card).queryByText("Superseded by 0007") !== null,
        lesson: within(card).queryByText("Lesson 1") !== null,
      }).toEqual({ struck: "Confundía &str con String", replacedBy: true, lesson: false });
    });

    it("should show no lesson on a change of mission", async () => {
      // Given
      renderAt(`/dojos/${RUST}/records/`, { records: RECORDS });

      // When
      const card = await screen.findByRole("article", {
        name: "La misión pasa a firmware en ESP32",
      });

      // Then
      expect({
        kind: within(card).queryByText("Mission changed") !== null,
        lesson: within(card).queryByText(/^Lesson/) !== null,
      }).toEqual({ kind: true, lesson: false });
    });

    it("should end with the read-only note", async () => {
      // Given
      renderAt(`/dojos/${RUST}/records/`, { records: RECORDS });

      // When
      await screen.findByRole("heading", { level: 1, name: "Learning records" });

      // Then
      expect(screen.getByRole("main").textContent?.endsWith(NOTE)).toEqual(true);
    });
  });

  describe("given records from lessons 1 and 2, opened for lesson 1", () => {
    it("should show only lesson 1's records, with a chip naming the lesson", async () => {
      // When
      renderAt(`/dojos/${RUST}/records/?lesson=1`, { records: BY_LESSON });

      // Then
      const chip = await screen.findByRole("button", { name: "Lesson 1" });
      expect({ chip: chip.textContent, cards: cardTitles() }).toEqual({
        chip: "Lesson 1",
        cards: ["Distingue mover de prestar", "Asignar un String no lo copia"],
      });
    });

    it("should show every record once the learner clears the lesson's chip", async () => {
      // Given
      const { user, search } = renderAt(`/dojos/${RUST}/records/?lesson=1`, {
        records: BY_LESSON,
      });
      const chip = await screen.findByRole("button", { name: "Lesson 1" });

      // When
      await user.click(chip);

      // Then
      await waitFor(() => expect(cardTitles()).toHaveLength(4));
      expect({
        chip: screen.queryByRole("button", { name: "Lesson 1" }),
        search: search(),
      }).toEqual({ chip: null, search: {} });
    });
  });

  describe("given a record that breaks its contract", () => {
    it("should show it as a plain card with its Markdown, counted only in All", async () => {
      // Given
      renderAt(`/dojos/${RUST}/records/`, {
        records: [
          { number: 9, kind: null, raw: "# Adivinó\nSin **más**." },
          record(8, "understood", 3, "Distingue mover de prestar"),
        ],
      });

      // When
      const heading = await screen.findByRole("heading", { name: "Adivinó" });

      // Then
      const card = heading.closest("article");
      expect({
        number: card === null ? false : within(card).queryByText("0009") !== null,
        markdown: card?.querySelector("strong")?.textContent ?? null,
        chips: chips().slice(0, 2),
      }).toEqual({
        number: true,
        markdown: "más",
        chips: [
          ["All 2", true],
          ["Understood 1", false],
        ],
      });
    });
  });

  describe.each([
    ["", "../reference/borrowing.md"],
    [" with an anchor", "../reference/borrowing.md#moves"],
  ])("given a record that links to a reference%s", (_, href) => {
    it("should open the reference in the reader", async () => {
      // Given
      const { user, path } = renderAt(`/dojos/${RUST}/records/`, {
        records: [
          {
            ...record(8, "understood", 3, "Distingue mover de prestar"),
            body: `Repasó [la chuleta](${href}).`,
          },
        ],
      });
      const link = await screen.findByRole("link", { name: "la chuleta" });

      // When
      await user.click(link);

      // Then
      await waitFor(() => expect(path()).toEqual(`/dojos/${RUST}/references/borrowing/`));
    });
  });

  describe("given a record that links to a file by its name alone", () => {
    it("should show the link as its text", async () => {
      // Given
      renderAt(`/dojos/${RUST}/records/`, {
        records: [
          {
            ...record(8, "understood", 3, "Distingue mover de prestar"),
            body: "Repasó [la chuleta](borrowing.md).",
          },
        ],
      });

      // When
      const card = (
        await screen.findByRole("heading", { name: "Distingue mover de prestar" })
      ).closest("article");

      // Then
      expect({
        text: card?.textContent?.includes("Repasó la chuleta.") ?? false,
        link: card === null ? null : within(card).queryByRole("link", { name: "la chuleta" }),
      }).toEqual({ text: true, link: null });
    });
  });
});

function record(
  number: number,
  kind: "understood" | "prior" | "corrected" | "mission",
  lesson: number | null,
  title: string,
): ValidLearningRecord {
  return { number, kind, lesson, title, body: `Lo que mostró en ${title}.`, supersededBy: null };
}

// Each chip's name and whether it is pressed.
function chips() {
  return within(screen.getByRole("group", { name: "Filter by kind" }))
    .getAllByRole("button")
    .map((chip) => [chip.textContent, chip.getAttribute("aria-pressed") === "true"]);
}

// Each card's title, in the order shown.
function cardTitles() {
  return within(screen.getByRole("main"))
    .queryAllByRole("article")
    .map((card) => within(card).queryByRole("heading", { level: 3 })?.textContent ?? null);
}

function renderAt(path: string, main: { records: ReadonlyArray<LearningRecord> }) {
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
          Ref.set(store.learningRecords, new Map([[RUST, main.records]])),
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
    search: () => router.state.location.search,
  };
}
