import { Tooltip, TooltipContent, TooltipTrigger } from "@dojo/ui/components/tooltip";
import { CheckIcon, CopyIcon } from "lucide-react";
import { useEffect, useState } from "react";
import type { CodeBlock as CodeBlockData } from "@/domain/entities/lesson.entity";
import { CodeHighlighter, languageName } from "@/ui/components/shared/CodeHighlighter";

export type CodeBlockProps = { block: CodeBlockData };

/** Code to read, highlighted, with its language and a button that copies it. */
export function CodeBlock({ block }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const reset = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(reset);
  }, [copied]);
  return (
    <div
      data-slot="code-block"
      className="my-6 overflow-hidden rounded-(--radius) border bg-card font-sans"
    >
      <div className="flex items-center justify-between border-b bg-muted py-1.5 pr-2 pl-3.5 text-xs font-medium text-muted-foreground">
        <span>{languageName(block.language)}</span>
        <Tooltip>
          <TooltipTrigger
            render={
              <button
                type="button"
                aria-label="Copy code"
                className="rounded p-1 hover:bg-accent hover:text-foreground"
                onClick={() => {
                  void navigator.clipboard.writeText(block.code).then(() => setCopied(true));
                }}
              />
            }
          >
            {copied ? <CheckIcon className="size-3.5" /> : <CopyIcon className="size-3.5" />}
          </TooltipTrigger>
          <TooltipContent side="bottom">{copied ? "Copied" : "Copy code"}</TooltipContent>
        </Tooltip>
      </div>
      <CodeHighlighter code={block.code} language={block.language} />
    </div>
  );
}
