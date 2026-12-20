import { Tooltip, TooltipContent, TooltipTrigger } from "@dojo/ui/components/tooltip";
import { cn } from "@dojo/ui/lib/utils";
import { ArrowUpIcon } from "lucide-react";
import { useId } from "react";
import { useSettingsPanel } from "../../../application/contexts/settings/settings-panel.context";
import { useConnection } from "../../../application/queries/connection/use-connection.query";

export function Launcher() {
  const headingId = useId();
  const { data: connection } = useConnection();
  const firstRun = useSettingsPanel(
    (panel) => panel.status === "open" && panel.mode === "first-run",
  );
  // Locked until the connection is known, so the box never takes input before Claude is connected,
  // and through the first run, which only Continue ends.
  const locked = connection === undefined || connection.inUse === null || firstRun;

  return (
    <div className="grid min-h-full place-items-center px-10 py-16">
      <div className="w-full max-w-[600px]">
        <DojoMark />
        <h1 id={headingId} className="mt-5 mb-2 font-serif text-[34px] leading-tight">
          What do you want to learn?
        </h1>
        <p className="mb-6 text-[15px] text-muted-foreground">
          Each Dojo is one topic you learn with a tutor. Say it in your own words, in any language.
        </p>
        <div
          className={cn("rounded-xl border border-input bg-card shadow-sm", locked && "opacity-60")}
        >
          <textarea
            rows={3}
            aria-labelledby={headingId}
            disabled={locked}
            placeholder={locked ? "Connect Claude first" : "A topic, a skill or a question"}
            className="block w-full resize-none border-0 bg-transparent px-4 pt-4 pb-1 text-base outline-none disabled:cursor-not-allowed"
          />
          <div className="flex items-center justify-between px-2.5 pb-2.5">
            {locked ? <NoModelChip /> : <span />}
            <span className="grid size-8 place-items-center rounded-full bg-primary text-primary-foreground opacity-30">
              <ArrowUpIcon className="size-4" />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function NoModelChip() {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span className="inline-flex h-7 items-center gap-1.5 px-2 text-xs text-muted-foreground/60" />
        }
      >
        <span className="size-2 rounded-full bg-muted-foreground/40" />
        No model yet
      </TooltipTrigger>
      <TooltipContent side="bottom">Connect Claude to choose a model</TooltipContent>
    </Tooltip>
  );
}

function DojoMark() {
  return (
    <svg width="36" height="36" viewBox="0 0 22 22" aria-hidden="true">
      <rect width="22" height="22" rx="6" fill="var(--primary)" />
      <rect x="5" y="5" width="5" height="12" rx="1.2" fill="var(--primary-foreground)" />
      <rect
        x="12"
        y="5"
        width="5"
        height="5"
        rx="1.2"
        fill="var(--primary-foreground)"
        opacity=".85"
      />
      <rect
        x="12"
        y="12"
        width="5"
        height="5"
        rx="1.2"
        fill="var(--primary-foreground)"
        opacity=".6"
      />
    </svg>
  );
}
