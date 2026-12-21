/**
 * The script every `custom` block runs ahead of its own: it speaks the bridge with the lesson
 * over `postMessage`, as `{ dojo: <kind>, … }`, applies the theme, reports the body's height and
 * any uncaught error, and gives the block `window.dojo`.
 * It runs in the block's opaque origin, so it is plain JavaScript and trusts only its parent.
 */
export const BLOCK_BRIDGE_SCRIPT = `(() => {
  const post = (message) => parent.postMessage(message, "*");
  const setTheme = (theme) => document.documentElement.classList.toggle("dark", theme === "dark");
  // The app follows the system appearance, so the block starts in it rather than flash light
  // until init confirms it.
  setTheme(matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  const reportHeight = () =>
    post({ dojo: "height", value: Math.ceil(document.body.getBoundingClientRect().height) });
  const fromHost = {
    init: (message) => setTheme(message.theme),
  };
  addEventListener("message", (event) => {
    const message = event.data;
    if (event.source !== parent || message === null || typeof message !== "object") return;
    if (Object.hasOwn(fromHost, message.dojo)) fromHost[message.dojo](message);
  });
  addEventListener("error", (event) =>
    post({ dojo: "error", message: event.error == null ? event.message : String(event.error) }),
  );
  window.dojo = {
    ask: (text) => post({ dojo: "ask", text: String(text) }),
  };
  addEventListener("load", () => {
    reportHeight();
    new ResizeObserver(reportHeight).observe(document.body);
  });
})();`;
