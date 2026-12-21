import { Window } from "happy-dom";
import { afterEach, describe, expect, it } from "vitest";
import { BLOCK_BRIDGE_SCRIPT, blockStartScript } from "./block-bridge.script";

const pages: Array<Window> = [];

afterEach(async () => {
  await Promise.all(pages.splice(0).map((page) => page.happyDOM.close()));
});

const ANSWER_BLOCK = { answerable: true, answer: null, state: null, readOnly: false };

describe("BLOCK_BRIDGE_SCRIPT", () => {
  describe("given a block whose script throws", () => {
    it("should post the uncaught error as the block's error", async () => {
      // Given
      const html = `<script>throw new ReferenceError("STEPS is not defined");</script>`;

      // When
      const posted = await runBlock(html);

      // Then
      expect(posted.filter(notHeight)).toEqual([
        { dojo: "error", message: "ReferenceError: STEPS is not defined" },
      ]);
    });
  });

  describe("given a block that asks about something", () => {
    it("should post the text dojo.ask is given", async () => {
      // Given
      const html = `<script>dojo.ask("¿Por qué crece al doble?");</script>`;

      // When
      const posted = await runBlock(html);

      // Then
      expect(posted.filter(notHeight)).toEqual([{ dojo: "ask", text: "¿Por qué crece al doble?" }]);
    });
  });

  describe("given an answer block that starts with an answer and a UI state", () => {
    it("should hand them to the block's own scripts as dojo.answer and dojo.state", () => {
      // Given
      const start = { ...ANSWER_BLOCK, answer: [0, 1, 2, 3], state: { step: 2 } };

      // When
      const { window } = openBlock(
        start,
        "<script>window.seen = { answer: dojo.answer, state: dojo.state, readOnly: dojo.readOnly };</script>",
      );

      // Then
      expect(window.seen).toEqual({ answer: [0, 1, 2, 3], state: { step: 2 }, readOnly: false });
    });
  });

  describe("given an answer block", () => {
    it("should send the answer the block sets, and keep it as dojo.answer", () => {
      // Given
      const { window, sent } = openBlock(ANSWER_BLOCK);

      // When
      window.dojo.setAnswer([3, 1, 0, 2]);

      // Then
      expect({ sent, answer: window.dojo.answer }).toEqual({
        sent: [{ dojo: "answer", value: [3, 1, 0, 2] }],
        answer: [3, 1, 0, 2],
      });
    });

    it("should send the UI state the block sets, and keep it as dojo.state", () => {
      // Given
      const { window, sent } = openBlock(ANSWER_BLOCK);

      // When
      window.dojo.setState({ step: 3 });

      // Then
      expect({ sent, state: window.dojo.state }).toEqual({
        sent: [{ dojo: "state", value: { step: 3 } }],
        state: { step: 3 },
      });
    });

    it("should take the answer, state and read-only flag init brings, and its theme", () => {
      // Given
      const { window, fromHost } = openBlock(ANSWER_BLOCK);

      // When
      fromHost({ dojo: "init", answer: [1], state: { a: 1 }, readOnly: true, theme: "dark" });

      // Then
      expect({
        answer: window.dojo.answer,
        state: window.dojo.state,
        readOnly: window.dojo.readOnly,
        dark: window.document.documentElement.classList.contains("dark"),
      }).toEqual({ answer: [1], state: { a: 1 }, readOnly: true, dark: true });
    });

    it("should ignore an init from a window other than its parent", () => {
      // Given
      const { window, fromElsewhere } = openBlock(ANSWER_BLOCK);

      // When
      fromElsewhere({ dojo: "init", answer: [1], state: null, readOnly: true, theme: "dark" });

      // Then
      expect({ answer: window.dojo.answer, readOnly: window.dojo.readOnly }).toEqual({
        answer: null,
        readOnly: false,
      });
    });
  });

  describe("given a figure", () => {
    it("should fail to set an answer, sending nothing", () => {
      // Given
      const { window, sent } = openBlock({ ...ANSWER_BLOCK, answerable: false });

      // When
      const error = thrownBy(() => window.dojo.setAnswer(1));

      // Then
      expect({ error: error instanceof window.Error, sent, answer: window.dojo.answer }).toEqual({
        error: true,
        sent: [],
        answer: null,
      });
    });
  });

  describe("given an answer block made read-only by init", () => {
    it("should fail to set an answer, sending nothing", () => {
      // Given
      const { window, sent, fromHost } = openBlock({ ...ANSWER_BLOCK, answer: [0, 1] });
      fromHost({ dojo: "init", answer: [0, 1], state: null, readOnly: true, theme: "light" });

      // When
      const error = thrownBy(() => window.dojo.setAnswer(1));

      // Then
      expect({ error: error instanceof window.Error, sent, answer: window.dojo.answer }).toEqual({
        error: true,
        sent: [],
        answer: [0, 1],
      });
    });

    it("should still send the UI state the block sets", () => {
      // Given
      const { window, sent, fromHost } = openBlock(ANSWER_BLOCK);
      fromHost({ dojo: "init", answer: null, state: null, readOnly: true, theme: "light" });

      // When
      window.dojo.setState({ tab: 1 });

      // Then
      expect(sent).toEqual([{ dojo: "state", value: { tab: 1 } }]);
    });
  });
});

// The block's page as main serves it, scripts and all, in a window that is its own parent, so what
// the bridge posts to the lesson arrives at the page itself.
async function runBlock(html: string): Promise<ReadonlyArray<unknown>> {
  const page = new Window({
    settings: {
      enableJavaScriptEvaluation: true,
      suppressInsecureJavaScriptEnvironmentWarning: true,
    },
  });
  pages.push(page);
  const posted: Array<unknown> = [];
  page.addEventListener("message", (event) => posted.push((event as unknown as MessageEvent).data));
  page.document.write(
    `<!doctype html><html><head><script>${BLOCK_BRIDGE_SCRIPT}</script></head><body>${html}</body></html>`,
  );
  await page.happyDOM.waitUntilComplete();
  return posted;
}

function notHeight(message: unknown): boolean {
  return (message as { readonly dojo: string }).dojo !== "height";
}

// The block's page as main serves it, in a window whose parent is a fake that keeps what the
// bridge posts. Its load never runs, so no height report joins them.
function openBlock(start: Parameters<typeof blockStartScript>[0], html = "") {
  const window = new Window({
    settings: {
      enableJavaScriptEvaluation: true,
      suppressInsecureJavaScriptEnvironmentWarning: true,
    },
  });
  pages.push(window);
  const sent: Array<unknown> = [];
  const parent = { postMessage: (message: unknown) => sent.push(message) };
  Object.defineProperty(window, "parent", { value: parent });
  window.document.write(
    `<!doctype html><html><head>${blockStartScript(start)}<script>${BLOCK_BRIDGE_SCRIPT}</script></head><body>${html}</body></html>`,
  );
  const post = (source: unknown, data: unknown) =>
    window.dispatchEvent(new window.MessageEvent("message", { data, source: source as never }));
  return {
    window: window as unknown as Window & { dojo: Dojo; seen?: unknown },
    sent,
    fromHost: (data: unknown) => post(parent, data),
    fromElsewhere: (data: unknown) => post({ postMessage: () => undefined }, data),
  };
}

type Dojo = {
  readonly answer: unknown;
  readonly state: unknown;
  readonly readOnly: boolean;
  setAnswer(value: unknown): void;
  setState(value: unknown): void;
  ask(text: string): void;
};

function thrownBy(f: () => void): unknown {
  try {
    f();
    return undefined;
  } catch (error) {
    return error;
  }
}
