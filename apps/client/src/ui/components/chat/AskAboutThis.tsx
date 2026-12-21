import { Button } from "@dojo/ui/components/button";
import { Kbd } from "@dojo/ui/components/kbd";
import { TextQuoteIcon } from "lucide-react";
import { type RefObject, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { usePendingPassages } from "../../../application/contexts/chat/pending-passages.context";
import { useAskAboutSelection } from "../../../application/hooks/chat/use-ask-about-selection.hook";
import {
  type PassageSegment,
  type PassageSource,
  passageOf,
} from "../../../domain/value-objects/message.vo";
import { isShortcut } from "../../lib/shortcut";

export type AskAboutThisProps = {
  /** Only text selected inside it gives a passage. */
  within: RefObject<HTMLElement | null>;
  /**
   * The source of a passage that starts in the block carrying this `data-block-id`, or outside
   * any.
   */
  sourceOf: (blockId: string | null) => PassageSource;
};

type Selected = { readonly passage: PassageSegment; readonly range: Range };

/**
 * Offers "Ask about this" over text selected in `within`, as ⌘L does, putting the passage in the
 * composer. The passage stays tinted while it waits there.
 */
export function AskAboutThis({ within, sourceOf }: AskAboutThisProps) {
  const askAboutSelection = useAskAboutSelection();
  const [offer, setOffer] = useState<Selected | null>(null);
  const pending = usePendingPassages((passages) => passages.map((passage) => passage.id));
  const ask = ({ passage, range }: Selected) => {
    tint(range, askAboutSelection(passage));
    document.getSelection()?.removeAllRanges();
    setOffer(null);
  };

  useEffect(() => {
    // Shown once the learner lets go, so it doesn't chase a drag.
    const onRelease = (event: Event) => {
      if (event.target instanceof Element && event.target.closest("[data-slot='ask-about-this']"))
        return;
      setOffer(selectedIn(within.current, sourceOf));
    };
    const onSelectionChange = () => {
      if (document.getSelection()?.isCollapsed !== false) setOffer(null);
    };
    // It sits where the selection was, so it goes once that scrolls, and only then: the chat
    // scrolls on its own as the tutor writes.
    const onScroll = (event: Event) => {
      if (
        event.target instanceof Node &&
        within.current !== null &&
        !event.target.contains(within.current)
      )
        return;
      setOffer(null);
    };
    document.addEventListener("mouseup", onRelease);
    document.addEventListener("keyup", onRelease);
    document.addEventListener("selectionchange", onSelectionChange);
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => {
      document.removeEventListener("mouseup", onRelease);
      document.removeEventListener("keyup", onRelease);
      document.removeEventListener("selectionchange", onSelectionChange);
      document.removeEventListener("scroll", onScroll, { capture: true });
    };
  }, [within, sourceOf]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.metaKey || event.ctrlKey || event.altKey || !isShortcut(event, "l")) return;
      // Read before the composer takes the focus, which moves the selection.
      const selected = selectedIn(within.current, sourceOf);
      if (selected === null) return;
      event.preventDefault();
      ask(selected);
    };
    // Captured, so it claims a ⌘L with a selection before the chat's own ⌘L opens the composer.
    window.addEventListener("keydown", onKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", onKeyDown, { capture: true });
  });

  useEffect(() => {
    if (within.current !== null) untintAllBut(within.current, new Set(pending));
  }, [within, pending]);

  if (offer === null) return null;
  const at = offer.range.getBoundingClientRect();
  return createPortal(
    <div
      data-slot="ask-about-this"
      className="fixed z-50 -translate-x-1/2 -translate-y-full pb-2"
      style={{ left: at.left + at.width / 2, top: at.top }}
    >
      <Button
        className="shadow-md"
        // Keeps the selection, which a press elsewhere would clear.
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => ask(offer)}
      >
        <TextQuoteIcon aria-hidden="true" className="size-3.5" />
        Ask about this
        <Kbd aria-hidden="true" className="bg-primary-foreground/20 text-inherit">
          ⌘L
        </Kbd>
      </Button>
    </div>,
    document.body,
  );
}

// A passage only from a selection inside `container`; one spanning blocks takes the block it
// starts in.
function selectedIn(
  container: HTMLElement | null,
  sourceOf: AskAboutThisProps["sourceOf"],
): Selected | null {
  const selection = document.getSelection();
  if (container === null || selection === null || selection.rangeCount === 0) return null;
  if (selection.isCollapsed) return null;
  const range = selection.getRangeAt(0);
  if (!container.contains(range.commonAncestorContainer)) return null;
  const start =
    range.startContainer instanceof Element
      ? range.startContainer
      : range.startContainer.parentElement;
  const block = start?.closest<HTMLElement>("[data-block-id]") ?? null;
  const inside = block !== null && container.contains(block);
  const passage = passageOf(
    textOf(range),
    sourceOf(inside ? (block.dataset.blockId ?? null) : null),
  );
  return passage === null ? null : { passage, range: range.cloneRange() };
}

// KaTeX renders each formula twice, as MathML and as HTML, so a formula reads as the TeX the tutor
// wrote, whole even when the selection starts or ends inside it.
function textOf(range: Range): string {
  const whole = range.cloneRange();
  const startMath = mathAround(whole.startContainer);
  if (startMath !== null) whole.setStartBefore(startMath);
  const endMath = mathAround(whole.endContainer);
  if (endMath !== null) whole.setEndAfter(endMath);
  const fragment = whole.cloneContents();
  for (const math of fragment.querySelectorAll(".katex")) {
    const tex = math.querySelector('annotation[encoding="application/x-tex"]')?.textContent ?? "";
    math.replaceWith(`$${tex}$`);
  }
  return fragment.textContent;
}

function mathAround(node: Node): Element | null {
  const element = node instanceof Element ? node : node.parentElement;
  return element?.closest(".katex") ?? null;
}

// Wraps each piece of text in the range, leaving the node the page rendered in place as the
// piece before, so the page can still update it; untintAllBut joins them back.
function tint(range: Range, id: string) {
  for (const node of textNodesIn(range)) {
    const start = node === range.startContainer ? range.startOffset : 0;
    const end = node === range.endContainer ? range.endOffset : node.length;
    if (start >= end) continue;
    const piece = node.splitText(start);
    piece.splitText(end - start);
    const mark = document.createElement("span");
    mark.className = "passage-pending";
    mark.dataset.passageId = id;
    piece.replaceWith(mark);
    mark.append(piece);
  }
}

function textNodesIn(range: Range): ReadonlyArray<Text> {
  const root = range.commonAncestorContainer;
  if (root instanceof Text) return [root];
  const nodes: Array<Text> = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node instanceof Text && range.intersectsNode(node)) nodes.push(node);
  }
  return nodes;
}

// Each tint has the text it split off on either side, which it joins back into one node, unless a
// later tint split the text inside it, which then stays as it is.
function untintAllBut(container: HTMLElement, kept: ReadonlySet<string>) {
  for (const mark of container.querySelectorAll<HTMLElement>(".passage-pending")) {
    if (!mark.isConnected || kept.has(mark.dataset.passageId ?? "")) continue;
    const before = mark.previousSibling;
    const after = mark.nextSibling;
    const text = mark.childNodes.length === 1 ? mark.firstChild : null;
    if (text instanceof Text && before instanceof Text && after instanceof Text) {
      before.data += text.data + after.data;
      after.remove();
      mark.remove();
    } else mark.replaceWith(...mark.childNodes);
  }
}
