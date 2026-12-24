import { cn } from "@dojo/ui/lib/utils";
import { CodeHighlighter } from "@/ui/components/shared/CodeHighlighter";

export type CodeEditorProps = {
  value: string;
  language: string;
  readOnly: boolean;
  onChange(value: string): void;
};

const INDENT = "    ";

/**
 * A code answer, highlighted as it is typed, with Tab indenting; it never runs. The text is typed
 * into a transparent textarea laid exactly over its own highlight, and both wrap alike, so the
 * editor grows with the code and never scrolls inside.
 */
export function CodeEditor({ value, language, readOnly, onChange }: CodeEditorProps) {
  return (
    <div
      data-slot="code-editor"
      className={cn(
        "relative min-h-28 rounded-[calc(var(--radius)-2px)] border border-input bg-card focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/25",
        readOnly && "opacity-85",
      )}
    >
      <div inert className="pointer-events-none">
        {/* A pre drops a final newline, which the textarea shows as an empty last line. */}
        <CodeHighlighter
          code={`${value}\n`}
          language={language}
          className={cn(
            TEXT,
            "overflow-hidden [&_pre]:whitespace-pre-wrap [&_pre]:[word-break:break-word]",
          )}
        />
      </div>
      <textarea
        aria-label="Your answer"
        value={value}
        readOnly={readOnly}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          // Shift+Tab still leaves the editor, so the keyboard is never trapped in it.
          if (event.key !== "Tab" || event.shiftKey || event.metaKey || event.ctrlKey) return;
          if (event.altKey || readOnly) return;
          event.preventDefault();
          const editor = event.currentTarget;
          const { selectionStart: start, selectionEnd: end, value: before } = editor;
          editor.value = before.slice(0, start) + INDENT + before.slice(end);
          editor.setSelectionRange(start + INDENT.length, start + INDENT.length);
          onChange(editor.value);
        }}
        // The browser scrolls a textarea to its caret before the highlight below has grown to
        // the new line, and a scrolled textarea would stay a line off its highlight.
        onScroll={(event) => {
          event.currentTarget.scrollTop = 0;
          event.currentTarget.scrollLeft = 0;
        }}
        className={cn(
          TEXT,
          "absolute inset-0 size-full resize-none overflow-hidden bg-transparent text-transparent caret-foreground outline-none selection:bg-primary/20 placeholder:text-muted-foreground",
        )}
      />
    </div>
  );
}

const TEXT =
  "px-4 py-3.5 font-mono text-[13px] leading-[1.65] whitespace-pre-wrap [tab-size:4] [word-break:break-word]";
