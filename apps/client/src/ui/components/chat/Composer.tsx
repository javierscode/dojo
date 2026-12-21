import { Kbd } from "@dojo/ui/components/kbd";
import { cn } from "@dojo/ui/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@dojo/ui/components/tooltip";
import type { JSONContent } from "@tiptap/core";
import Document from "@tiptap/extension-document";
import Paragraph from "@tiptap/extension-paragraph";
import Text from "@tiptap/extension-text";
import { UndoRedo } from "@tiptap/extensions";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { EditorContent, useEditor } from "@tiptap/react";
import { ArrowUpIcon, SquareIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  hasContent,
  type Message,
  type MessageSegment,
  type PassageSegment,
} from "../../../domain/value-objects/message.vo";
import { Passage, passageOfNode } from "./PassageNode";

export type ComposerProps = {
  label: string;
  placeholder: string;
  /** False while a send is on its way; ↵ then keeps the text where it is. */
  canSend: boolean;
  /** While the tutor works, the send button becomes Stop. */
  working: boolean;
  /** Takes no text at all, such as while the connection is broken; the placeholder says why. */
  disabled?: boolean;
  /** The message the box opens with, such as what the learner wrote before it moved. */
  initialMessage?: Message;
  /** Called with the message after each change, sending included. */
  onChange?: (message: Message) => void;
  /** Passages to insert as tokens where the cursor is, in order, each once. */
  passages?: ReadonlyArray<{ readonly id: string; readonly passage: PassageSegment }>;
  onPassageInserted?: (id: string) => void;
  /** Called with the ids of the passages whose tokens the learner removed. */
  onPassagesRemoved?: (ids: ReadonlyArray<string>) => void;
  onSend: (message: Message) => void;
  onStop: () => void;
  /** Shown at the left of the footer, such as the model chip. */
  chip?: ReactNode;
  /** The box takes the focus each time this changes after it mounts. */
  focusRequest?: number;
};

/**
 * The message box: ↵ sends, ⇧↵ starts a new line, and ⌘. stops the tutor while it works. Passages
 * sit in the text as tokens.
 */
export function Composer({
  label,
  placeholder,
  canSend,
  working,
  disabled = false,
  initialMessage = [],
  onChange,
  passages = [],
  onPassageInserted,
  onPassagesRemoved,
  onSend,
  onStop,
  chip,
  focusRequest = 0,
}: ComposerProps) {
  const [empty, setEmpty] = useState(!hasContent(initialMessage));
  const editor = useEditor({
    extensions: [Document, Paragraph, Text, UndoRedo, Passage],
    content: toDoc(initialMessage),
    autofocus: "end",
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-label": label,
        "aria-multiline": "true",
        "aria-placeholder": placeholder,
        class: "max-h-60 overflow-auto px-3.5 pt-3 pb-1 text-sm outline-none [&_p]:m-0",
      },
      // useEditor hands the editor these props again on every render, so they see the current ones.
      handleKeyDown: (_view, event): boolean => {
        // ⌘↵ finishes the lesson, wherever the focus is, so it never sends.
        if (event.key !== "Enter" || event.isComposing || event.metaKey) return false;
        // Without hard breaks in the schema, a new line is a new paragraph.
        if (event.shiftKey) return editor.commands.splitBlock();
        send();
        return true;
      },
    },
    onUpdate: ({ editor, transaction }) => {
      const message = messageOf(editor.state.doc);
      setEmpty(!hasContent(message));
      onChange?.(message);
      const kept = new Set(passageIdsOf(editor.state.doc));
      const gone = passageIdsOf(transaction.before).filter((id) => !kept.has(id));
      if (gone.length > 0) onPassagesRemoved?.(gone);
    },
  });
  useEffect(() => editor.setEditable(!disabled), [editor, disabled]);
  useInsertPassages(editor, passages, onPassageInserted);
  useFocusOnRequest(editor, focusRequest);
  const send = () => {
    const message = messageOf(editor.state.doc);
    if (!canSend || disabled || !hasContent(message)) return;
    onSend(message);
    editor.commands.clearContent(true);
  };
  useStopShortcut(working, onStop);

  return (
    <div
      className={cn("rounded-xl border border-input bg-card shadow-sm", disabled && "opacity-60")}
    >
      <div className="relative">
        {empty ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-3 left-3.5 text-sm text-muted-foreground"
          >
            {placeholder}
          </span>
        ) : null}
        <EditorContent editor={editor} />
      </div>
      <div className="flex items-center justify-between px-2 pb-2">
        <div>{chip}</div>
        {working ? (
          <Tooltip>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  aria-label="Stop"
                  onClick={onStop}
                  className="grid size-7 place-items-center rounded-full bg-foreground text-background"
                />
              }
            >
              <SquareIcon className="size-3 fill-current" />
            </TooltipTrigger>
            <TooltipContent side="bottom">
              Stop
              <Kbd>⌘.</Kbd>
            </TooltipContent>
          </Tooltip>
        ) : (
          <Tooltip>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  aria-label="Send"
                  disabled={!canSend || disabled || empty}
                  onClick={send}
                  className="grid size-7 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-30"
                />
              }
            >
              <ArrowUpIcon className="size-4" />
            </TooltipTrigger>
            <TooltipContent side="bottom">
              Send
              <Kbd>↵</Kbd>
            </TooltipContent>
          </Tooltip>
        )}
      </div>
    </div>
  );
}

// Each passage goes in once, at the cursor, which ends up after it, even if the box blurred: the
// editor keeps its selection.
function useInsertPassages(
  editor: ReturnType<typeof useEditor>,
  passages: NonNullable<ComposerProps["passages"]>,
  onInserted: ComposerProps["onPassageInserted"],
) {
  const done = useRef(new Set<string>());
  useEffect(() => {
    for (const { id, passage } of passages) {
      if (done.current.has(id)) continue;
      done.current.add(id);
      editor
        .chain()
        .focus()
        .insertContent({
          type: "passage",
          attrs: { id, text: passage.text, source: passage.source },
        })
        .run();
      onInserted?.(id);
    }
  }, [editor, passages, onInserted]);
}

// A box that mounts on a request already takes the focus on its own.
function useFocusOnRequest(editor: ReturnType<typeof useEditor>, request: number) {
  const handled = useRef(request);
  useEffect(() => {
    if (handled.current === request) return;
    handled.current = request;
    editor.commands.focus();
  }, [editor, request]);
}

// Each line is its own paragraph, as ⇧↵ makes them, and the text stays text, not parsed HTML.
function toDoc(message: Message): JSONContent {
  const lines: Array<Array<JSONContent>> = [[]];
  for (const segment of message) {
    if (segment._tag === "Passage") {
      lines.at(-1)?.push({
        type: "passage",
        attrs: { id: null, text: segment.text, source: segment.source },
      });
      continue;
    }
    segment.text.split("\n").forEach((part, index) => {
      if (index > 0) lines.push([]);
      if (part !== "") lines.at(-1)?.push({ type: "text", text: part });
    });
  }
  return {
    type: "doc",
    content: lines.map((content) => ({
      type: "paragraph",
      ...(content.length === 0 ? {} : { content }),
    })),
  };
}

// Lines join with a line break, and text next to text joins into one segment.
function messageOf(doc: ProseMirrorNode): Message {
  const segments: Array<MessageSegment> = [];
  const addText = (text: string) => {
    const last = segments.at(-1);
    if (last?._tag === "Text")
      segments[segments.length - 1] = { _tag: "Text", text: last.text + text };
    else if (text !== "") segments.push({ _tag: "Text", text });
  };
  doc.forEach((line, _offset, index) => {
    if (index > 0) addText("\n");
    line.forEach((node) => {
      if (node.type.name === Passage.name) segments.push(passageOfNode(node));
      else addText(node.text ?? "");
    });
  });
  return segments;
}

function passageIdsOf(doc: ProseMirrorNode): ReadonlyArray<string> {
  const ids: Array<string> = [];
  doc.descendants((node) => {
    if (node.type.name === Passage.name && typeof node.attrs.id === "string")
      ids.push(node.attrs.id);
  });
  return ids;
}

function useStopShortcut(working: boolean, onStop: () => void) {
  useEffect(() => {
    if (!working) return;
    const onKeyDown = (event: KeyboardEvent) => {
      // ⇧ is let through: AZERTY types the period with it.
      if (event.key !== "." || !event.metaKey || event.ctrlKey || event.altKey) return;
      event.preventDefault();
      if (!event.repeat) onStop();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [working, onStop]);
}
