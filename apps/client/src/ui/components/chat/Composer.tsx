import { Kbd } from "@dojo/ui/components/kbd";
import { cn } from "@dojo/ui/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@dojo/ui/components/tooltip";
import Document from "@tiptap/extension-document";
import Paragraph from "@tiptap/extension-paragraph";
import Text from "@tiptap/extension-text";
import { UndoRedo } from "@tiptap/extensions";
import { EditorContent, useEditor } from "@tiptap/react";
import { ArrowUpIcon, SquareIcon } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import type { Message } from "../../../domain/value-objects/message.vo";

export type ComposerProps = {
  label: string;
  placeholder: string;
  /** False while a send is on its way; ↵ then keeps the text where it is. */
  canSend: boolean;
  /** While the tutor works, the send button becomes Stop. */
  working: boolean;
  /** Takes no text at all, such as while the connection is broken; the placeholder says why. */
  disabled?: boolean;
  /** The text the box opens with, such as what the learner typed before it moved. */
  initialText?: string;
  /** Called with the text after each change, sending included. */
  onTextChange?: (text: string) => void;
  onSend: (message: Message) => void;
  onStop: () => void;
  /** Shown at the left of the footer, such as the model chip. */
  chip?: ReactNode;
};

/** The message box: ↵ sends, ⇧↵ starts a new line, and ⌘. stops the tutor while it works. */
export function Composer({
  label,
  placeholder,
  canSend,
  working,
  disabled = false,
  initialText = "",
  onTextChange,
  onSend,
  onStop,
  chip,
}: ComposerProps) {
  const [empty, setEmpty] = useState(initialText.trim() === "");
  const editor = useEditor({
    extensions: [Document, Paragraph, Text, UndoRedo],
    content: toDoc(initialText),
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
    onUpdate: ({ editor }) => {
      const text = textOf(editor);
      setEmpty(text.trim() === "");
      onTextChange?.(text);
    },
  });
  useEffect(() => editor.setEditable(!disabled), [editor, disabled]);
  const send = () => {
    const text = textOf(editor);
    if (!canSend || disabled || text.trim() === "") return;
    onSend([{ _tag: "Text", text }]);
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

// Each line is its own paragraph, as ⇧↵ makes them, and the text stays text, not parsed HTML.
function toDoc(text: string) {
  return {
    type: "doc",
    content: text.split("\n").map((line) => ({
      type: "paragraph",
      ...(line === "" ? {} : { content: [{ type: "text", text: line }] }),
    })),
  };
}

function textOf(editor: { getText: (options: { blockSeparator: string }) => string }): string {
  return editor.getText({ blockSeparator: "\n" });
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
