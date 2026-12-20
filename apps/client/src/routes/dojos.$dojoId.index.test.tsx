import { DojoId } from "@dojo/api-schema";
import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen, within } from "@testing-library/react";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as ManagedRuntime from "effect/ManagedRuntime";
import * as Ref from "effect/Ref";
import { afterEach, describe, expect, it } from "vitest";
import { Connection } from "../domain/entities/connection.entity";
import { Dojo } from "../domain/entities/dojo.entity";
import * as InMemoryConnectionRepository from "../infrastructure/repositories/connection/in-memory-connection.repository";
import * as InMemoryDojoRepository from "../infrastructure/repositories/dojo/in-memory-dojo.repository";
import * as InMemoryServerEventRepository from "../infrastructure/repositories/server-event/in-memory-server-event.repository";
import { routeTree } from "../routeTree.gen";

afterEach(cleanup);

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

describe("InterviewPage", () => {
  describe("given a Dojo whose tutor is working", () => {
    it("should show the interview in the centre, with no chat column", async () => {
      // Given
      renderAt(`/dojos/${RUST}/`, [
        new Dojo({ id: RUST, name: "Rust para firmware", phase: "planning", turn: "tutor" }),
      ]);

      // When
      await screen.findByPlaceholderText("Answer your tutor…");

      // Then
      expect({
        chat: screen.queryByRole("complementary") !== null,
        switcher: switcherTexts("R", "Rust para firmware", "Planning, tutor is working"),
      }).toEqual({
        chat: false,
        switcher: ["R", "Rust para firmware", "Planning, tutor is working"],
      });
    });
  });

  describe("given a Dojo waiting for the learner", () => {
    it("should say it is the learner's turn", async () => {
      // Given
      renderAt(`/dojos/${RUST}/`, [
        new Dojo({ id: RUST, name: "pan de masa madre", phase: "planning", turn: "learner" }),
      ]);

      // When
      await screen.findByPlaceholderText("Answer your tutor…");

      // Then
      expect(switcherTexts("P", "pan de masa madre", "Planning, your turn")).toEqual([
        "P",
        "pan de masa madre",
        "Planning, your turn",
      ]);
    });
  });
});

function renderAt(path: string, dojos: ReadonlyArray<Dojo>) {
  const runtime = ManagedRuntime.make(
    Layer.mergeAll(
      InMemoryConnectionRepository.layer,
      InMemoryDojoRepository.layer,
      InMemoryServerEventRepository.layer,
    ),
  );
  runtime.runSync(
    Effect.all([
      InMemoryConnectionRepository.InMemoryConnectionStore.use((store) =>
        Ref.set(store.connection, new Connection({ inUse: "claude-code", hasApiKey: false })),
      ),
      InMemoryDojoRepository.InMemoryDojoStore.use((store) => Ref.set(store.dojos, dojos)),
    ]),
  );
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    trailingSlash: "always",
    context: { runtime, queryClient: new QueryClient() },
  });
  render(<RouterProvider router={router} />);
  return { router };
}

// The texts of the switcher card that the sidebar shows, in the order asked.
function switcherTexts(...texts: ReadonlyArray<string>) {
  const sidebar = screen.getByRole("navigation");
  return texts.filter((text) => within(sidebar).queryAllByText(text).length > 0);
}
