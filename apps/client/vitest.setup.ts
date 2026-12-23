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
