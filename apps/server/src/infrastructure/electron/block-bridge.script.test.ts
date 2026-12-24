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

  describe("given a block whose promise rejects unhandled", () => {
    it("should post the rejection's reason as the block's error", async () => {
      // Given
      // Chromium dispatches unhandledrejection on its own; happy-dom never does, so the block
      // plays the browser's part.
      const html = `<script>
        const event = new Event("unhandledrejection");
        event.reason = new TypeError("steps.map is not a function");
        dispatchEvent(event);
      </script>`;

      // When
      const posted = await runBlock(html);

      // Then
      expect(posted.filter(notHeight)).toEqual([
        { dojo: "error", message: "TypeError: steps.map is not a function" },
      ]);
    });
  });

  describe("given a block whose CDN script fails to load", () => {
    it("should post that it couldn't load the script", async () => {
      // Given
      const html = `<script async src="https://cdn.example.com/steps.js"></script>`;

      // When
      const posted = await runBlock(html);

      // Then
      expect(posted.filter(notHeight)).toEqual([
        { dojo: "error", message: "Couldn't load https://cdn.example.com/steps.js" },
      ]);
    });
  });

  describe("given a block whose content grows with the frame, as one sized in vh does", () => {
    it("should post an error naming the cause instead of its height", async () => {
      // Given
      const html = `<script>document.body.getBoundingClientRect = () => ({ height: 5001 });</script>`;

      // When
      const posted = await runBlock(html);

      // Then
      expect(posted).toEqual([{ dojo: "error", message: TOO_TALL }]);
    });

    it("should post the height of a block exactly 5000px tall", async () => {
      // Given
      const html = `<script>document.body.getBoundingClientRect = () => ({ height: 5000 });</script>`;

      // When
      const posted = await runBlock(html);

      // Then
      expect(posted).toEqual([{ dojo: "height", value: 5000 }]);
    });
  });

  describe("given a block whose ResizeObserver loop leaves notifications undelivered", () => {
    it("should ignore the notice Chromium reports as an error", async () => {
      // Given
      // Chromium dispatches this on its own; happy-dom never does, so the block plays its part.
      const html = `<script>
        dispatchEvent(new ErrorEvent("error", {
          message: "ResizeObserver loop completed with undelivered notifications.",
        }));
      </script>`;

      // When
      const posted = await runBlock(html);

      // Then
      expect(posted.filter(notHeight)).toEqual([]);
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

  describe("given a block with links", () => {
    it("should post a click on a web link for the lesson to open, keeping the frame where it is", () => {
      // Given
      const { window, sent } = openBlock(
        ANSWER_BLOCK,
        '<a href="https://example.com/docs"><b>Docs</b></a>',
      );
      const event = new window.MouseEvent("click", { bubbles: true, cancelable: true });

      // When
      window.document.querySelector("b")?.dispatchEvent(event);

      // Then
      expect({ sent, prevented: event.defaultPrevented }).toEqual({
        sent: [{ dojo: "open", url: "https://example.com/docs" }],
        prevented: true,
      });
    });

    it("should ignore a click on a link the block handles itself", () => {
      // Given
      const { window, sent } = openBlock(
        ANSWER_BLOCK,
        '<a href="https://example.com/docs" onclick="event.preventDefault()">Docs</a>',
      );

      // When
      window.document.querySelector("a")?.click();

      // Then
      expect(sent).toEqual([]);
    });

    it("should ignore a click on a link to anything but the web", () => {
      // Given
      const { window, sent } = openBlock(
        ANSWER_BLOCK,
        '<a href="#steps">Steps</a><a href="file:///etc/passwd">File</a>',
      );
      const links = [...window.document.querySelectorAll("a")];

      // When
      const prevented = links.map((link) => {
        const event = new window.MouseEvent("click", { bubbles: true, cancelable: true });
        link.dispatchEvent(event);
        return event.defaultPrevented;
      });

      // Then
      expect({ sent, prevented }).toEqual({ sent: [], prevented: [false, false] });
    });
  });

  describe("given a block with the focus", () => {
    it("should post the app's shortcuts the learner presses, for the lesson to act on", async () => {
      // Given
      const { window, sent } = openBlock(ANSWER_BLOCK);

      // When
      for (const key of APP_SHORTCUTS) press(window, key);
      await nextTask(window);

      // Then
      expect(sent.filter(notHeight)).toEqual(
        APP_SHORTCUTS.map(({ key, code, altKey = false, shiftKey = false }) => ({
          dojo: "shortcut",
          key,
          code,
          altKey,
          shiftKey,
          repeat: false,
        })),
      );
    });

    it("should ignore a shortcut the block handles itself, even after the bridge hears it", async () => {
      // Given
      const { window, sent } = openBlock(
        ANSWER_BLOCK,
        `<script>addEventListener("keydown", (event) => event.preventDefault());</script>`,
      );

      // When
      press(window, { key: "b", code: "KeyB" });
      await nextTask(window);

      // Then
      expect(sent.filter(notHeight)).toEqual([]);
    });

    it("should ignore keys that aren't the app's shortcuts", async () => {
      // Given
      const { window, sent } = openBlock(ANSWER_BLOCK);

      // When
      for (const key of [
        { key: "c", code: "KeyC" },
        { key: "B", code: "KeyB", shiftKey: true },
        { key: "b", code: "KeyB", ctrlKey: true },
        { key: "¬", code: "KeyL", altKey: true },
        { key: "Enter", code: "Enter", shiftKey: true },
      ])
        press(window, key);
      press(window, { key: "b", code: "KeyB", metaKey: false });
      await nextTask(window);

      // Then
      expect(sent.filter(notHeight)).toEqual([]);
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

    it("should keep the answer and state the block set as it started over those init brings", () => {
      // Given
      const { window, fromHost } = openBlock(
        ANSWER_BLOCK,
        "<script>dojo.setAnswer([2]); dojo.setState({ visits: 1 });</script>",
      );

      // When
      fromHost({ dojo: "init", answer: null, state: null, readOnly: false, theme: "light" });
      window.dojo.setState({ ...(window.dojo.state as object), tab: 2 });

      // Then
      expect({ answer: window.dojo.answer, state: window.dojo.state }).toEqual({
        answer: [2],
        state: { visits: 1, tab: 2 },
      });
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

  describe("given a block that saves a value over 64 KiB as UTF-8 JSON", () => {
    // 32,768 "é" make 65,538 bytes of JSON with their quotes, yet only 32,770 characters.
    const TOO_BIG = "é".repeat(32_768);

    it("should fail to set it as the answer, sending nothing", () => {
      // Given
      const { window, sent } = openBlock(ANSWER_BLOCK);

      // When
      const error = thrownBy(() => window.dojo.setAnswer(TOO_BIG));

      // Then
      expect({
        error: error instanceof window.RangeError,
        message: (error as Error | undefined)?.message,
        sent,
        answer: window.dojo.answer,
      }).toEqual({
        error: true,
        message: "A block can save at most 64 KiB of JSON.",
        sent: [],
        answer: null,
      });
    });

    it("should fail to set it as the UI state, sending nothing", () => {
      // Given
      const { window, sent } = openBlock(ANSWER_BLOCK);

      // When
      const error = thrownBy(() => window.dojo.setState({ text: TOO_BIG }));

      // Then
      expect({ error: error instanceof window.RangeError, sent, state: window.dojo.state }).toEqual(
        { error: true, sent: [], state: null },
      );
    });

    it("should send a value of exactly 64 KiB", () => {
      // Given
      const { window, sent } = openBlock(ANSWER_BLOCK);
      const exact = "é".repeat(32_767);

      // When
      window.dojo.setAnswer(exact);

      // Then
      expect(sent).toEqual([{ dojo: "answer", value: exact }]);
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

// ⌘B, ⌥⌘B, ⌘L, ⌘↵ and ⌘., the last with the ⇧ AZERTY types a period with.
const APP_SHORTCUTS: ReadonlyArray<Key> = [
  { key: "b", code: "KeyB" },
  { key: "∫", code: "KeyB", altKey: true },
  { key: "l", code: "KeyL" },
  { key: "Enter", code: "Enter" },
  { key: ".", code: "Comma", shiftKey: true },
];

// The bridge waits a task before it posts a shortcut, so the test waits one too.
function nextTask(window: Window): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve));
}

type Key = {
  readonly key: string;
  readonly code: string;
  readonly altKey?: boolean;
  readonly shiftKey?: boolean;
  readonly ctrlKey?: boolean;
  readonly metaKey?: boolean;
};

// A key pressed with ⌘ unless it says otherwise, in the focused body of the block.
function press(window: Window, key: Key) {
  window.document.body.dispatchEvent(
    new window.KeyboardEvent("keydown", { metaKey: true, ...key, bubbles: true, cancelable: true }),
  );
}

const TOO_TALL =
  "The block grew past 5000px. Content sized in vh, such as min-height: 100vh, grows with the frame, which is as tall as the block; size it in px or rem instead.";

// The block's page as main serves it, scripts and all, in a window that is its own parent, so what
// the bridge posts to the lesson arrives at the page itself.
async function runBlock(html: string): Promise<ReadonlyArray<unknown>> {
  const page = new Window({
    // happy-dom logs each script it fails to load; the bridge's report is what the test reads.
    console: { ...console, error: () => undefined },
    settings: {
      enableJavaScriptEvaluation: true,
      suppressInsecureJavaScriptEnvironmentWarning: true,
      // No request leaves the test: every script a block loads from a CDN is missing.
      fetch: {
        interceptor: {
          beforeAsyncRequest: async ({ window }) => new window.Response("", { status: 404 }),
        },
      },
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
// bridge posts. Its load runs only once a test awaits a task, and only then a height joins them.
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
