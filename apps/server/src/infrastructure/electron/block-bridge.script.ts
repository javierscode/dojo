/**
 * The script every `custom` block runs ahead of its own: it speaks the bridge with the lesson
 * over `postMessage`, as `{ dojo: <kind>, … }`, gives the block the `dojo` API, applies the theme,
 * reports the body's height and any uncaught error, unhandled rejection or script that fails to
 * load, and hands the lesson the web links the learner follows and the app's shortcuts they press.
 * It runs in the block's opaque origin, so it is plain JavaScript and trusts only its parent.
 */
export const BLOCK_BRIDGE_SCRIPT = `(() => {
  const post = (message) => parent.postMessage(message, "*");
  const setTheme = (theme) => document.documentElement.classList.toggle("dark", theme === "dark");
  // The app follows the system appearance, so the block starts in it rather than flash light
  // until init confirms it.
  setTheme(matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  // The frame takes the height the body reports, so content sized in vh grows with it forever.
  const MAX_HEIGHT = 5000;
  let resizes = null;
  const reportHeight = () => {
    const height = Math.ceil(document.body.getBoundingClientRect().height);
    if (height <= MAX_HEIGHT) return post({ dojo: "height", value: height });
    resizes?.disconnect();
    post({
      dojo: "error",
      message:
        "The block grew past 5000px. Content sized in vh, such as min-height: 100vh, grows " +
        "with the frame, which is as tall as the block; size it in px or rem instead.",
    });
  };
  // Main writes what the block starts with ahead of this script, so the block's own scripts read
  // it as they run; init only arrives once the page has loaded.
  const start = JSON.parse(document.getElementById("dojo-start")?.textContent || "{}");
  const answerable = start.answerable === true;
  let answer = start.answer ?? null;
  let state = start.state ?? null;
  let readOnly = start.readOnly === true;
  // init arrives after the block's own scripts ran, so it must not undo what they set.
  let answerSet = false;
  let stateSet = false;
  // Kept as the JSON the lesson stores, so the block reads back what it gets on its next load.
  // Main refuses more than 64 KiB, so the block hears of it here rather than lose it silently.
  const asJson = (value) => {
    const json = JSON.stringify(value);
    if (json === undefined) throw new TypeError("A block can save only a JSON value.");
    if (new TextEncoder().encode(json).length > 64 * 1024)
      throw new RangeError("A block can save at most 64 KiB of JSON.");
    return JSON.parse(json);
  };
  Object.defineProperty(window, "dojo", {
    value: Object.freeze({
      get answer() {
        return answer;
      },
      get state() {
        return state;
      },
      get readOnly() {
        return readOnly;
      },
      setAnswer(value) {
        if (!answerable) throw new Error("This block isn't marked answer, so it records no answer.");
        if (readOnly) throw new Error("The lesson is finished, so this block's answer is frozen.");
        answer = asJson(value);
        answerSet = true;
        post({ dojo: "answer", value: answer });
      },
      setState(value) {
        state = asJson(value);
        stateSet = true;
        post({ dojo: "state", value: state });
      },
      ask(text) {
        post({ dojo: "ask", text: String(text) });
      },
    }),
  });
  const fromHost = {
    init: (message) => {
      if (!answerSet) answer = message.answer;
      if (!stateSet) state = message.state;
      readOnly = message.readOnly;
      setTheme(message.theme);
    },
  };
  addEventListener("message", (event) => {
    const message = event.data;
    if (event.source !== parent || message === null || typeof message !== "object") return;
    if (Object.hasOwn(fromHost, message.dojo)) fromHost[message.dojo](message);
  });
  // Following a link would navigate the frame, which the app's frame-src refuses, so the lesson
  // opens web links in the system browser instead.
  addEventListener("click", (event) => {
    const link =
      event.target instanceof Element ? event.target.closest("a[href], area[href]") : null;
    if (event.defaultPrevented || link === null || !/^https?:$/.test(link.protocol)) return;
    event.preventDefault();
    post({ dojo: "open", url: link.href });
  });
  // The frame keeps the keyboard, so the lesson never hears its own shortcuts while the focus is
  // here. These mirror its ⌘B, ⌥⌘B, ⌘L, ⌘↵ and ⌘. listeners.
  const isKey = (event, letter) =>
    event.key.toLowerCase() === letter ||
    (event.altKey && event.code === "Key" + letter.toUpperCase());
  const isAppShortcut = (event) =>
    event.metaKey &&
    !event.ctrlKey &&
    ((isKey(event, "b") && !event.shiftKey) ||
      (isKey(event, "l") && !event.altKey) ||
      (event.key === "Enter" && !event.altKey && !event.shiftKey) ||
      (event.key === "." && !event.altKey));
  addEventListener("keydown", (event) => {
    if (!isAppShortcut(event)) return;
    // A task later, so a listener the block added after this one has had its say.
    setTimeout(() => {
      if (event.defaultPrevented) return;
      const { key, code, altKey, shiftKey, repeat } = event;
      post({ dojo: "shortcut", key, code, altKey, shiftKey, repeat });
    });
  });
  // Captured, because a script that fails to load fires an error that doesn't bubble.
  addEventListener(
    "error",
    (event) => {
      // Chromium reports a ResizeObserver that resizes what it observes as an error, though
      // nothing broke.
      if (event instanceof ErrorEvent && event.message.startsWith("ResizeObserver loop")) return;
      if (event instanceof ErrorEvent)
        post({ dojo: "error", message: event.error == null ? event.message : String(event.error) });
      else if (event.target instanceof HTMLScriptElement)
        post({ dojo: "error", message: "Couldn't load " + event.target.src });
    },
    true,
  );
  addEventListener("unhandledrejection", (event) =>
    post({ dojo: "error", message: String(event.reason) }),
  );
  addEventListener("load", () => {
    resizes = new ResizeObserver(reportHeight);
    resizes.observe(document.body);
    reportHeight();
  });
})();`;

/** What a `custom` block starts with, as main knows it when it serves the block's page. */
export type BlockStart = {
  /** Marked `answer`, so it can record one. */
  readonly answerable: boolean;
  readonly answer: unknown;
  readonly state: unknown;
  readonly readOnly: boolean;
};

/** The element that carries `start` into the page, ahead of the bridge script that reads it. */
export function blockStartScript(start: BlockStart): string {
  // A "<" escaped in the JSON can't close the element, whatever the block saved.
  const json = JSON.stringify(start).replaceAll("<", "\\u003c");
  return `<script type="application/json" id="dojo-start">${json}</script>`;
}
