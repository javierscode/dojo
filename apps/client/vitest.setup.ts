// It runs in vitest's Node worker, not in the renderer.
// oxlint-disable-next-line no-restricted-imports
import nodeConsole from "node:console";

// happy-dom lacks the CSS Custom Highlight API, which tints the passages waiting in the composer.
class Highlight extends Set<AbstractRange> {
  priority = 0;
  type: HighlightType = "highlight";
}
Object.assign(globalThis, { Highlight });
// happy-dom builds a new `CSS` on every read, so the registry goes on its prototype.
Object.defineProperty(Object.getPrototypeOf(CSS), "highlights", {
  value: new Map<string, Highlight>(),
});

// happy-dom computes an empty `display` for the elements its defaults leave out, such as `code` and
// `span`, where a browser gives CSS's initial value, inline.
const computedStyle = globalThis.getComputedStyle;
globalThis.getComputedStyle = (element, pseudoElement) => {
  const style = computedStyle(element, pseudoElement);
  if (style.display !== "") return style;
  return new Proxy(style, {
    get: (target, key) => {
      if (key === "display") return "inline";
      const value: unknown = Reflect.get(target, key, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
};

// happy-dom logs an error for every iframe it won't load, and the custom blocks' frames are
// iframes. It took Node's console before vitest put its own in place, so `onConsoleLog` never sees
// these; only this one message is dropped, and every other error still prints.
const error = nodeConsole.error.bind(nodeConsole);
nodeConsole.error = (...args: Array<unknown>) => {
  const [first] = args;
  if (first instanceof Error && first.message.includes("Iframe page loading is disabled")) return;
  error(...args);
};
