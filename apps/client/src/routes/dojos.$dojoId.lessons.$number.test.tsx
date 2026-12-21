import type * as Api from "@dojo/api-schema";
import { DojoId, LessonNumber, Seq } from "@dojo/api-schema";
import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, render, screen } from "@testing-library/react";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as ManagedRuntime from "effect/ManagedRuntime";
import * as Ref from "effect/Ref";
import { afterEach, describe, expect, it } from "vitest";
import { Connection } from "../domain/entities/connection.entity";
import { Dojo } from "../domain/entities/dojo.entity";
import type { LessonSummary } from "../domain/entities/lesson-summary.entity";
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

const NOTE = "Your tutor proposes it from your learning records. Agree or change it in the chat.";

const OWNERSHIP: LessonSummary = {
  number: LessonNumber.make(1),
  status: "proposed",
  title: "Ownership",
  objective: "Predict moves",
  duration: 15,
  warmup: null,
};

describe("LessonPage", () => {
  describe("given lesson 1 proposed", () => {
    it("should show it as being agreed, with the blocks still to write", async () => {
      // Given
      renderAt(`/dojos/${RUST}/lessons/1/`, { lessons: [OWNERSHIP] });

      // When
      await screen.findByRole("heading", { level: 1, name: "Being agreed" });

      // Then
      expect(readingOrder()).toEqual([
        "Lesson 1",
        "Being agreed",
        NOTE,
        "Proposed",
        "Ownership",
        "Predict moves",
        "15 min",
        "Blocks",
        "Written once you agree.",
      ]);
    });
  });

  describe("given lesson 2 proposed with a warm-up", () => {
    it("should say what the warm-up covers", async () => {
      // Given
      renderAt(`/dojos/${RUST}/lessons/2/`, {
        lessons: [
          {
            ...OWNERSHIP,
            number: LessonNumber.make(2),
            title: "Borrowing",
            objective: "Lend without moving",
            duration: 20,
            warmup: "Moves, the question you missed.",
          },
        ],
      });

      // When
      await screen.findByRole("heading", { level: 1, name: "Being agreed" });

      // Then
      expect(readingOrder()).toEqual([
        "Lesson 2",
        "Being agreed",
        NOTE,
        "Proposed",
        "Borrowing",
        "Lend without moving",
        "20 min",
        "Warm-up: Moves, the question you missed.",
        "Blocks",
        "Written once you agree.",
      ]);
    });
  });

  describe("given no proposal for the lesson yet", () => {
    it("should say it isn't proposed, with the blocks still to write", async () => {
      // Given
      renderAt(`/dojos/${RUST}/lessons/1/`, { lessons: [] });

      // When
      await screen.findByRole("heading", { level: 1, name: "Not proposed yet" });

      // Then
      expect(readingOrder()).toEqual([
        "Lesson 1",
        "Not proposed yet",
        "Your tutor proposes each lesson in the chat.",
        "Blocks",
        "Written once you agree.",
      ]);
    });

    it("should show the proposal once the tutor makes it", async () => {
      // Given
      const { emit, setLessons } = renderAt(`/dojos/${RUST}/lessons/1/`, { lessons: [] });
      await screen.findByRole("heading", { level: 1, name: "Not proposed yet" });

      // When
      setLessons([OWNERSHIP]);
      emit({ _tag: "LessonProposed", dojoId: RUST, number: LessonNumber.make(1) });

      // Then
      expect(await screen.findByRole("heading", { level: 1, name: "Being agreed" })).toBeDefined();
    });
  });

  describe("given a lesson number that isn't one", () => {
    it("should say the lesson doesn't exist", async () => {
      // Given
      renderAt(`/dojos/${RUST}/lessons/abc/`, { lessons: [OWNERSHIP] });

      // When
      const missing = await screen.findByText("This lesson doesn't exist.");

      // Then
      expect(missing).toBeDefined();
    });
  });
});

function readingOrder() {
  const main = screen.getByRole("main");
  return [...main.querySelectorAll("h1, h2, h3, p, li")].map((node) => node.textContent);
}

function renderAt(path: string, main: { lessons: ReadonlyArray<LessonSummary> }) {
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
  const setLessons = (lessons: ReadonlyArray<LessonSummary>) =>
    runtime.runSync(
      InMemoryLessonRepository.InMemoryLessonStore.use((store) =>
        Ref.set(store.lessons, new Map([[RUST, lessons]])),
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
            name: "Rust para firmware",
            phase: "planning",
            turn: "learner",
            missionSaved: true,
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
    ]),
  );
  setLessons(main.lessons);
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    trailingSlash: "always",
    context: { runtime, queryClient: new QueryClient() },
  });
  render(<RouterProvider router={router} />);
  const events = runtime.runSync(InMemoryServerEventRepository.InMemoryServerEventStore);
  return {
    setLessons,
    emit: (event: Api.DojoEventDto) => act(() => events.emit("dojo", event)),
  };
}
