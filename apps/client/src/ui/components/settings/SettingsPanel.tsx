import type * as Api from "@dojo/api-schema";
import { Button } from "@dojo/ui/components/button";
import { RadioGroup } from "@dojo/ui/components/radio-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@dojo/ui/components/tooltip";
import { KeyRoundIcon, TerminalIcon, XIcon } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { useSetSettingsPanel } from "../../../application/contexts/settings/settings-panel.context";
import { useConnection } from "../../../application/queries/connection/use-connection.query";
import { close, type SettingsPanelMode } from "../../../domain/states/settings-panel.state";
import { ConnectionCard } from "./ConnectionCard";

export type SettingsPanelProps = {
  mode: SettingsPanelMode;
};

export function SettingsPanel({ mode }: SettingsPanelProps) {
  const headingId = useId();
  const setPanel = useSetSettingsPanel();
  const inUse = useConnection().data?.inUse ?? null;
  // The first run preselects nothing; later the panel opens on the connection in use.
  const [selected, setSelected] = useState<Api.ConnectionMethod | null>(
    mode === "first-run" ? null : inUse,
  );
  const copy = COPY[mode];
  useCloseOnEscape();

  return (
    <section
      aria-labelledby={headingId}
      className="flex h-full w-[400px] flex-col border-l bg-popover duration-250 ease-out animate-in fade-in-0 slide-in-from-right-6 motion-reduce:animate-none"
    >
      <div className="flex h-[52px] shrink-0 items-center justify-between px-5 [-webkit-app-region:drag]">
        <span className="text-sm font-medium">Settings</span>
        {mode === "settings" ? (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Close"
                  onClick={() => setPanel(close)}
                  className="-mr-1.5 text-muted-foreground [-webkit-app-region:no-drag]"
                />
              }
            >
              <XIcon />
            </TooltipTrigger>
            <TooltipContent side="bottom">Close (Esc or ⌘,)</TooltipContent>
          </Tooltip>
        ) : null}
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-5 pt-2 pb-5">
        <h2 id={headingId} className="text-[17px] font-semibold">
          {copy.title}
        </h2>
        <p className="mt-1 mb-5 text-sm text-muted-foreground">{copy.description}</p>
        <RadioGroup
          aria-label="How your tutor connects to Claude"
          value={selected}
          onValueChange={(method: Api.ConnectionMethod) => setSelected(method)}
          className="gap-2.5"
        >
          <ConnectionCard
            method="claude-code"
            icon={<TerminalIcon />}
            title="Claude Code login"
            description="Use the account you signed in to Claude Code with on this Mac."
            inUse={mode === "settings" && inUse === "claude-code"}
            selected={selected === "claude-code"}
          />
          <ConnectionCard
            method="api-key"
            icon={<KeyRoundIcon />}
            title="API key"
            description="Pay as you go with a key from the Anthropic Console."
            inUse={mode === "settings" && inUse === "api-key"}
            selected={selected === "api-key"}
          />
        </RadioGroup>
        <div className="mt-5 flex items-center justify-between gap-4">
          <p className="text-xs text-muted-foreground">{copy.hint}</p>
          {mode === "first-run" ? <Button disabled>Continue</Button> : null}
        </div>
      </div>
    </section>
  );
}

const COPY: Record<SettingsPanelMode, { title: string; description: string; hint: string }> = {
  "first-run": {
    title: "Connect Claude",
    description: "Your tutor runs on Claude. Choose how it signs in.",
    hint: "You can change this later in Settings (⌘,).",
  },
  settings: {
    title: "Claude",
    description: "How your tutor signs in to Claude.",
    hint: "A change applies once its check passes.",
  },
};

function useCloseOnEscape() {
  const setPanel = useSetSettingsPanel();
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // A popup inside the panel that handled Esc has already claimed it.
      if (event.key !== "Escape" || event.defaultPrevented) return;
      setPanel(close);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [setPanel]);
}
