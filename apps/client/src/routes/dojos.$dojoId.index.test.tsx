import type * as Api from "@dojo/api-schema";
import { DojoId, Seq } from "@dojo/api-schema";
import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as ManagedRuntime from "effect/ManagedRuntime";
import * as Ref from "effect/Ref";
import { afterEach, describe, expect, it } from "vitest";
import { Connection } from "../domain/entities/connection.entity";
import { Dojo } from "../domain/entities/dojo.entity";
import { Transcript } from "../domain/entities/transcript.entity";
import * as InMemoryConnectionRepository from "../infrastructure/repositories/connection/in-memory-connection.repository";
import * as InMemoryDojoRepository from "../infrastructure/repositories/dojo/in-memory-dojo.repository";
import * as InMemoryServerEventRepository from "../infrastructure/repositories/server-event/in-memory-server-event.repository";
import * as InMemorySessionRepository from "../infrastructure/repositories/session/in-memory-session.repository";
import { routeTree } from "../routeTree.gen";

afterEach(cleanup);

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

const ASKED = new Transcript({
  seq: Seq.make(4),
  turn: "learner",
  items: [{ kind: "message", role: "tutor", text: "Hola, ¿para qué?" }],
});

describe("InterviewPage", () => {
  describe("given a Dojo whose tutor is working", () => {
    it("should show the interview in the centre, with no chat column", async () => {
      // Given
      renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({ id: RUST, name: "Rust para firmware", phase: "planning", turn: "tutor" }),
        ],
        transcripts: [[RUST, new Transcript({ seq: Seq.make(0), turn: "tutor", items: [] })]],
      });

      // When
      await screen.findByRole("textbox", { name: "Message your tutor" });

      // Then
      expect({
        chat: screen.queryByRole("complementary") !== null,
        placeholder: screen.queryByText("Answer your tutor…") !== null,
        switcher: switcherTexts("R", "Rust para firmware", "Planning, tutor is working"),
      }).toEqual({
        chat: false,
        placeholder: true,
        switcher: ["R", "Rust para firmware", "Planning, tutor is working"],
      });
    });
  });

  describe("given a Dojo waiting for the learner", () => {
    it("should say it is the learner's turn", async () => {
      // Given
      renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({ id: RUST, name: "pan de masa madre", phase: "planning", turn: "learner" }),
        ],
        transcripts: [[RUST, ASKED]],
      });

      // When
      await screen.findByRole("textbox", { name: "Message your tutor" });

      // Then
      expect(switcherTexts("P", "pan de masa madre", "Planning, your turn")).toEqual([
        "P",
        "pan de masa madre",
        "Planning, your turn",
      ]);
    });
  });

  describe("given the tutor's first reply streams in", () => {
    it("should show the reply as it is written, then the learner's turn", async () => {
      // Given
      const { emit } = renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({ id: RUST, name: "Rust para firmware", phase: "planning", turn: "tutor" }),
        ],
        transcripts: [[RUST, new Transcript({ seq: Seq.make(0), turn: "tutor", items: [] })]],
      });
      await screen.findByRole("textbox", { name: "Message your tutor" });

      // When
      emit({ _tag: "SessionStarted", dojoId: RUST, seq: Seq.make(1) });
      emit({ _tag: "TutorTextDelta", dojoId: RUST, seq: Seq.make(2), text: "Hola" });
      emit({ _tag: "TutorTextDelta", dojoId: RUST, seq: Seq.make(3), text: ", ¿para qué?" });
      emit({ _tag: "TurnChanged", dojoId: RUST, seq: Seq.make(4), turn: "learner" });

      // Then
      await screen.findByText("Hola, ¿para qué?");
      expect(pageState()).toEqual({
        thread: ["Hola, ¿para qué?"],
        status: "Your turn",
        switcher: ["Planning, your turn"],
        spinner: false,
      });
    });
  });

  describe("given the transcript already holds events up to seq 4", () => {
    it("should ignore a pushed event it already holds", async () => {
      // Given
      const { emit } = renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({ id: RUST, name: "Rust para firmware", phase: "planning", turn: "learner" }),
        ],
        transcripts: [[RUST, ASKED]],
      });
      await screen.findByText("Hola, ¿para qué?");

      // When
      emit({ _tag: "TutorTextDelta", dojoId: RUST, seq: Seq.make(3), text: ", ¿para qué?" });
      await act(nextFrame);

      // Then
      expect(threadTexts()).toEqual(["Hola, ¿para qué?"]);
    });

    it("should append a newer delta to the last tutor message", async () => {
      // Given
      const { emit } = renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({ id: RUST, name: "Rust para firmware", phase: "planning", turn: "learner" }),
        ],
        transcripts: [[RUST, ASKED]],
      });
      await screen.findByText("Hola, ¿para qué?");

      // When
      emit({ _tag: "TutorTextDelta", dojoId: RUST, seq: Seq.make(5), text: " ¿Más?" });

      // Then
      await screen.findByText("Hola, ¿para qué? ¿Más?");
      expect(threadTexts()).toEqual(["Hola, ¿para qué? ¿Más?"]);
    });

    it("should ignore an event that is not one of the Dojo's", async () => {
      // Given
      const { emit } = renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({ id: RUST, name: "Rust para firmware", phase: "planning", turn: "learner" }),
        ],
        transcripts: [[RUST, ASKED]],
      });
      await screen.findByText("Hola, ¿para qué?");

      // When
      emit({ _tag: "TutorTextDelta", dojoId: RUST, seq: "5", text: " ¿Más?" });
      emit({
        _tag: "TutorTextDelta",
        dojoId: "9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d",
        seq: 5,
        text: " ¿Más?",
      });
      await act(nextFrame);

      // Then
      expect(threadTexts()).toEqual(["Hola, ¿para qué?"]);
    });
  });

  describe("given the Dojo list reloads with an older turn after a pushed turn change", () => {
    it("should keep the learner's turn and let them send", async () => {
      // Given
      const { emit, user, reloadDojos } = renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({ id: RUST, name: "Rust para firmware", phase: "planning", turn: "tutor" }),
        ],
        transcripts: [[RUST, new Transcript({ seq: Seq.make(0), turn: "tutor", items: [] })]],
      });
      await focusedComposer();
      emit({ _tag: "TurnChanged", dojoId: RUST, seq: Seq.make(1), turn: "learner" });
      await waitFor(() => expect(pageState().status).toEqual("Your turn"));

      // When
      await reloadDojos([
        new Dojo({ id: RUST, name: "Rust para firmware", phase: "planning", turn: "tutor" }),
      ]);
      await user.keyboard("Para un ESP32");

      // Then
      expect({
        ...pageState(),
        send: screen.getByRole("button", { name: "Send" }).hasAttribute("disabled"),
      }).toEqual({
        thread: [],
        status: "Your turn",
        switcher: ["Planning, your turn"],
        spinner: false,
        send: false,
      });
    });
  });

  describe("given the tutor uses a tool", () => {
    it("should show its line with a spinner while it runs", async () => {
      // Given
      const { emit } = renderAt(`/dojos/${RUST}/`, {
        dojos: [new Dojo({ id: RUST, name: "pan", phase: "planning", turn: "tutor" })],
        transcripts: [[RUST, new Transcript({ seq: Seq.make(0), turn: "tutor", items: [] })]],
      });
      await screen.findByRole("textbox", { name: "Message your tutor" });

      // When
      emit(searched(1, "running"));

      // Then
      await screen.findByText(SEARCHED);
      expect(activityLines()).toEqual([{ text: SEARCHED, spinning: true }]);
    });

    it("should keep the line, static, once the tool is done", async () => {
      // Given
      const { emit } = renderAt(`/dojos/${RUST}/`, {
        dojos: [new Dojo({ id: RUST, name: "pan", phase: "planning", turn: "tutor" })],
        transcripts: [[RUST, new Transcript({ seq: Seq.make(0), turn: "tutor", items: [] })]],
      });
      await screen.findByRole("textbox", { name: "Message your tutor" });
      emit(searched(1, "running"));
      await screen.findByText(SEARCHED);

      // When
      emit(searched(2, "done"));

      // Then
      await waitFor(() => expect(activityLines()).toEqual([{ text: SEARCHED, spinning: false }]));
    });

    it("should keep a failed tool's line, static and muted", async () => {
      // Given
      const { emit } = renderAt(`/dojos/${RUST}/`, {
        dojos: [new Dojo({ id: RUST, name: "pan", phase: "planning", turn: "tutor" })],
        transcripts: [[RUST, new Transcript({ seq: Seq.make(0), turn: "tutor", items: [] })]],
      });
      await screen.findByRole("textbox", { name: "Message your tutor" });
      emit(searched(1, "running"));
      await screen.findByText(SEARCHED);

      // When
      emit(searched(2, "failed"));

      // Then
      await waitFor(() =>
        expect(activityLines()).toEqual([{ text: SEARCHED, spinning: false, muted: true }]),
      );
    });

    it("should start a new tutor message for text written after the line", async () => {
      // Given
      const { emit } = renderAt(`/dojos/${RUST}/`, {
        dojos: [new Dojo({ id: RUST, name: "pan", phase: "planning", turn: "tutor" })],
        transcripts: [[RUST, new Transcript({ seq: Seq.make(0), turn: "tutor", items: [] })]],
      });
      await screen.findByRole("textbox", { name: "Message your tutor" });

      // When
      emit({ _tag: "TutorTextDelta", dojoId: RUST, seq: Seq.make(1), text: "Busco guías." });
      emit(searched(2, "running"));
      emit(searched(3, "done"));
      emit({ _tag: "TutorTextDelta", dojoId: RUST, seq: Seq.make(4), text: "Encontré cinco." });

      // Then
      await screen.findByText("Encontré cinco.");
      expect({ thread: threadTexts(), lines: activityLines() }).toEqual({
        thread: ["Busco guías.", "Encontré cinco."],
        lines: [{ text: SEARCHED, spinning: false }],
      });
    });
  });

  describe("given a transcript that kept the tutor's activity", () => {
    it("should read the line back as static", async () => {
      // Given
      renderAt(`/dojos/${RUST}/`, {
        dojos: [new Dojo({ id: RUST, name: "pan", phase: "planning", turn: "learner" })],
        transcripts: [
          [
            RUST,
            new Transcript({
              seq: Seq.make(6),
              turn: "learner",
              items: [
                { kind: "activity", id: "t1", label: "Resources saved", status: "done" },
                { kind: "message", role: "tutor", text: "He reunido cinco recursos." },
              ],
            }),
          ],
        ],
      });

      // When
      await screen.findByText("He reunido cinco recursos.");

      // Then
      expect(activityLines()).toEqual([{ text: "Resources saved", spinning: false }]);
    });
  });

  describe("given the learner's turn", () => {
    it("should send on ↵, with ⇧↵ breaking the line, and empty the composer", async () => {
      // Given
      const { user, sent } = renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({ id: RUST, name: "Rust para firmware", phase: "planning", turn: "learner" }),
        ],
        transcripts: [[RUST, ASKED]],
      });
      const composer = await focusedComposer();

      // When
      await user.keyboard("a{Shift>}{Enter}{/Shift}b{Enter}");

      // Then
      await waitFor(async () => expect((await sent()).length).toEqual(1));
      expect({ sent: await sent(), composer: composer.textContent }).toEqual({
        sent: [{ dojoId: RUST, message: [{ _tag: "Text", text: "a\nb" }] }],
        composer: "",
      });
    });

    it("should show the tutor working once the message is sent", async () => {
      // Given
      const { user } = renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({ id: RUST, name: "Rust para firmware", phase: "planning", turn: "learner" }),
        ],
        transcripts: [[RUST, ASKED]],
      });
      await focusedComposer();

      // When
      await user.keyboard("Para un ESP32");
      await user.click(screen.getByRole("button", { name: "Send" }));

      // Then
      await screen.findByText("Para un ESP32");
      await waitFor(() => expect(pageState().status).toEqual("Tutor is working"));
      expect({
        ...pageState(),
        send: screen.getByRole("button", { name: "Send" }).hasAttribute("disabled"),
      }).toEqual({
        thread: ["Hola, ¿para qué?", "Para un ESP32"],
        status: "Tutor is working",
        switcher: ["Planning, tutor is working"],
        spinner: true,
        send: true,
      });
    });
  });
});

function renderAt(
  path: string,
  main: {
    dojos: ReadonlyArray<Dojo>;
    transcripts: ReadonlyArray<readonly [DojoId, Transcript]>;
  },
) {
  const runtime = ManagedRuntime.make(
    Layer.mergeAll(
      InMemoryConnectionRepository.layer,
      InMemoryDojoRepository.layer,
      InMemorySessionRepository.layer,
      InMemoryServerEventRepository.layer,
    ),
  );
  runtime.runSync(
    Effect.all([
      InMemoryConnectionRepository.InMemoryConnectionStore.use((store) =>
        Ref.set(store.connection, new Connection({ inUse: "claude-code", hasApiKey: false })),
      ),
      InMemoryDojoRepository.InMemoryDojoStore.use((store) => Ref.set(store.dojos, main.dojos)),
      InMemorySessionRepository.InMemorySessionStore.use((store) =>
        Ref.set(store.transcripts, new Map(main.transcripts)),
      ),
    ]),
  );
  const queryClient = new QueryClient();
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    trailingSlash: "always",
    context: { runtime, queryClient },
  });
  const user = userEvent.setup();
  render(<RouterProvider router={router} />);
  const events = runtime.runSync(InMemoryServerEventRepository.InMemoryServerEventStore);
  return {
    user,
    // What main pushes may not decode, so a test can push anything.
    emit: (event: Api.DojoEventDto | Record<string, unknown>) =>
      act(() => events.emit("dojo", event)),
    // Refetches only the list, as creating a Dojo does, with main answering `dojos`.
    reloadDojos: async (dojos: ReadonlyArray<Dojo>) => {
      runtime.runSync(
        InMemoryDojoRepository.InMemoryDojoStore.use((store) => Ref.set(store.dojos, dojos)),
      );
      await act(() => queryClient.refetchQueries({ queryKey: ["dojos"] }));
    },
    sent: () =>
      runtime.runPromise(
        InMemorySessionRepository.InMemorySessionStore.use((store) => Ref.get(store.sent)),
      ),
  };
}

// The composer takes focus on its own, and typing before then would land outside its text.
async function focusedComposer() {
  const composer = await screen.findByRole("textbox", { name: "Message your tutor" });
  await waitFor(() => expect(document.activeElement).toBe(composer));
  return composer;
}

function pageState() {
  const main = screen.getByRole("main");
  return {
    thread: threadTexts(),
    status: ["Your turn", "Tutor is working"].find(
      (text) => within(main).queryByText(text) !== null,
    ),
    switcher: switcherTexts("Planning, your turn", "Planning, tutor is working"),
    spinner: screen.queryByRole("progressbar", { name: "Tutor is working" }) !== null,
  };
}

const SEARCHED = "Searched the web for tartine";

function searched(seq: number, status: Api.ActivityStatus): Api.ToolActivityChangedDto {
  return {
    _tag: "ToolActivityChanged",
    dojoId: RUST,
    seq: Seq.make(seq),
    id: "t1",
    label: SEARCHED,
    status,
  };
}

// Each line's text, whether it spins, and, only when it is, that it is muted.
function activityLines() {
  const thread = screen.getByRole("log", { name: "Conversation" });
  return within(thread)
    .queryAllByRole("status")
    .map((line) => ({
      text: line.textContent,
      spinning: within(line).queryByRole("progressbar") !== null,
      ...(line.dataset.status === "failed" ? { muted: true } : {}),
    }));
}

function threadTexts() {
  const thread = screen.getByRole("log", { name: "Conversation" });
  return within(thread)
    .queryAllByRole("article")
    .map((message) => message.textContent);
}

// The texts of the switcher card that the sidebar shows, in the order asked.
function switcherTexts(...texts: ReadonlyArray<string>) {
  const sidebar = screen.getByRole("navigation");
  return texts.filter((text) => within(sidebar).queryAllByText(text).length > 0);
}

function nextFrame() {
  return new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
}
