import { Kbd } from "@dojo/ui/components/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@dojo/ui/components/tooltip";
import Document from "@tiptap/extension-document";
import Paragraph from "@tiptap/extension-paragraph";
import Text from "@tiptap/extension-text";
import { UndoRedo } from "@tiptap/extensions";
import { EditorContent, useEditor } from "@tiptap/react";
import { ArrowUpIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { Message } from "../../../domain/value-objects/message.vo";

export type ComposerProps = {
  label: string;
  placeholder: string;
  /** False while the tutor works; ↵ then keeps the text where it is. */
  canSend: boolean;
  onSend: (message: Message) => void;
  /** Shown at the left of the footer, such as the model chip. */
  chip?: ReactNode;
};

/** The message box: ↵ sends, ⇧↵ starts a new line. */
export function Composer({ label, placeholder, canSend, onSend, chip }: ComposerProps) {
  const [empty, setEmpty] = useState(true);
  const editor = useEditor({
    extensions: [Document, Paragraph, Text, UndoRedo],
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
        if (event.key !== "Enter" || event.isComposing) return false;
        // Without hard breaks in the schema, a new line is a new paragraph.
        if (event.shiftKey) return editor.commands.splitBlock();
        send();
        return true;
      },
    },
    onUpdate: ({ editor }) => setEmpty(textOf(editor).trim() === ""),
  });
  const send = () => {
    const text = textOf(editor);
    if (!canSend || text.trim() === "") return;
    onSend([{ _tag: "Text", text }]);
    editor.commands.clearContent(true);
  };

  return (
    <div className="rounded-xl border border-input bg-card shadow-sm">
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
        <Tooltip>
          <TooltipTrigger
            render={
              <button
                type="button"
                aria-label="Send"
                disabled={!canSend || empty}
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
      </div>
    </div>
  );
}

function textOf(editor: { getText: (options: { blockSeparator: string }) => string }): string {
  return editor.getText({ blockSeparator: "\n" });
}
