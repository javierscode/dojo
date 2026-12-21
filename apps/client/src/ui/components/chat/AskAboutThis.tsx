import { Button } from "@dojo/ui/components/button";
import { Kbd } from "@dojo/ui/components/kbd";
import { cn } from "@dojo/ui/lib/utils";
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

type Offer = Selected & { readonly below: boolean };

/**
 * Offers "Ask about this" over text selected in `within`, as ⌘L does, putting the passage in the
 * composer. The passage stays tinted while it waits there.
 */
export function AskAboutThis({ within, sourceOf }: AskAboutThisProps) {
  const askAboutSelection = useAskAboutSelection();
  const [offer, setOffer] = useState<Offer | null>(null);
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
      const selected = selectedIn(within.current, sourceOf);
      // Over the pointer, it would take the rest of a multi-click: a double-click can select a
      // word just below the pointer, and the third click then lands on the offer, outside the
      // lesson, and Chromium selects text elsewhere in the window.
      const below =
        selected !== null &&
        event instanceof MouseEvent &&
        event.clientY < selected.range.getBoundingClientRect().top;
      setOffer(selected === null ? null : { ...selected, below });
    };
    // A triple-click can move the selection out of the lesson without collapsing it first.
    const onSelectionChange = () => {
      const live = selectedRange(within.current)?.range ?? null;
      setOffer((offer) =>
        offer !== null && live !== null && sameRange(offer.range, live) ? offer : null,
      );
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
    // Chromium ends a triple-click's paragraph at any block box, and KaTeX's hidden MathML copy of
    // an inline formula is one, so its own selection stops at a formula or runs on past the
    // paragraph, even out of the lesson.
    const onPress = (event: MouseEvent) => {
      if (event.detail < 3 || event.button !== 0) return;
      const paragraph = paragraphAt(within.current, event.target);
      if (paragraph === null) return;
      event.preventDefault();
      document.getSelection()?.selectAllChildren(paragraph);
    };
    document.addEventListener("mousedown", onPress);
    return () => document.removeEventListener("mousedown", onPress);
  }, [within]);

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
      className={cn("fixed z-50 -translate-x-1/2", offer.below ? "pt-2" : "-translate-y-full pb-2")}
      style={{ left: at.left + at.width / 2, top: offer.below ? at.bottom : at.top }}
    >
      <Button
        className="shadow-md"
        // Keeps the selection, which a press elsewhere would clear.
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          const live = selectedIn(within.current, sourceOf);
          if (live !== null && sameRange(live.range, offer.range)) ask(live);
          else setOffer(null);
        }}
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

function selectedIn(
  container: HTMLElement | null,
  sourceOf: AskAboutThisProps["sourceOf"],
): Selected | null {
  const selected = selectedRange(container);
  if (selected === null) return null;
  const passage = passageOf(textOf(selected.range), sourceOf(selected.blockId));
  return passage === null ? null : { passage, range: selected.range };
}

// The selection from where it starts in `container` to the end of the block it starts in, or of
// `container` outside any, so the passage is only text of the source it is labelled with.
function selectedRange(
  container: HTMLElement | null,
): { readonly range: Range; readonly blockId: string | null } | null {
  const selection = document.getSelection();
  if (container === null || selection === null || selection.rangeCount === 0) return null;
  if (selection.isCollapsed) return null;
  const range = selection.getRangeAt(0).cloneRange();
  const start =
    range.startContainer instanceof Element
      ? range.startContainer
      : range.startContainer.parentElement;
  if (start === null || !container.contains(start)) return null;
  const block = start.closest<HTMLElement>("[data-block-id]");
  const bounds = block !== null && container.contains(block) ? block : container;
  if (!bounds.contains(range.endContainer)) range.setEnd(bounds, bounds.childNodes.length);
  return { range, blockId: bounds === block ? (block.dataset.blockId ?? null) : null };
}

function sameRange(a: Range, b: Range): boolean {
  return (
    a.compareBoundaryPoints(Range.START_TO_START, b) === 0 &&
    a.compareBoundaryPoints(Range.END_TO_END, b) === 0
  );
}

// The block a triple-click on `target` selects: its nearest ancestor that isn't laid out inline.
// Fields keep their own triple-click.
function paragraphAt(container: HTMLElement | null, target: EventTarget | null): Element | null {
  if (container === null || !(target instanceof Element) || !container.contains(target))
    return null;
  if (target.closest(FIELDS) !== null) return null;
  let element = target;
  while (element !== container && element.parentElement !== null && isInline(element))
    element = element.parentElement;
  return element;
}

const FIELDS = "input, textarea, select, button, [contenteditable]:not([contenteditable='false'])";

function isInline(element: Element): boolean {
  const { display } = getComputedStyle(element);
  return display.startsWith("inline") || display === "contents";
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
