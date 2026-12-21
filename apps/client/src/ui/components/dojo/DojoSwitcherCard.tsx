import { Popover, PopoverContent, PopoverTrigger } from "@dojo/ui/components/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@dojo/ui/components/tooltip";
import { useNavigate } from "@tanstack/react-router";
import { ChevronsUpDownIcon, PlusIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useSetSettingsPanel } from "../../../application/contexts/settings/settings-panel.context";
import { useDojos } from "../../../application/queries/dojo/use-dojos.query";
import type { Dojo } from "../../../domain/entities/dojo.entity";
import { toggle } from "../../../domain/states/settings-panel.state";
import { isShortcut } from "../../lib/shortcut";
import { PHASE_NAMES } from "./DojoStatus";
import { DojoSwitcherMenu } from "./DojoSwitcherMenu";
import { Monogram } from "./Monogram";
import { SwitcherBadge } from "./SwitcherBadge";
import { TurnMarker } from "./TurnMarker";

export type DojoSwitcherCardProps = {
  /** The open Dojo; null at the launcher, where the card offers a new one instead. */
  dojo: Dojo | null;
  /** What a menu row shows in place of its phase while hovered. */
  rowAction?: ((dojo: Dojo) => ReactNode) | undefined;
};

/** The open Dojo, or New Dojo, at the head of the sidebar, which opens the menu to switch Dojos. */
export function DojoSwitcherCard({ dojo, rowAction }: DojoSwitcherCardProps) {
  const [open, setOpen] = useState(false);
  const popup = useRef<HTMLDivElement>(null);
  const { data: dojos = [] } = useDojos();
  const navigate = useNavigate();
  const setSettingsPanel = useSetSettingsPanel();
  const newDojo = () => {
    setOpen(false);
    void navigate({ to: "/" });
  };
  useNewDojoShortcut();
  const waiting = dojos.filter(
    (other) => other.id !== dojo?.id && !other.archived && other.turn === "learner",
  ).length;
  return (
    // The top padding keeps the badge inside the sidebar's scroll area, which clips it.
    <div className="relative px-3 pt-2 pb-4">
      <Popover
        open={open}
        onOpenChange={(next, details) => {
          // The Settings panel under the menu closes on an Esc nobody claimed.
          if (details.reason === "escape-key") details.event.preventDefault();
          setOpen(next);
        }}
      >
        <Tooltip>
          <TooltipTrigger
            render={
              <PopoverTrigger className="flex w-full items-center gap-3 rounded-xl bg-card px-2 py-2.5 text-left shadow-[0_0_0_1px_var(--sidebar-border),0_1px_2px_rgb(0_0_0/0.04)] hover:bg-[color-mix(in_srgb,var(--sidebar-accent)_45%,var(--card))] aria-expanded:bg-[color-mix(in_srgb,var(--sidebar-accent)_45%,var(--card))]" />
            }
          >
            {dojo === null ? <NewDojoFace /> : <DojoFace dojo={dojo} />}
            <ChevronsUpDownIcon aria-hidden="true" className="size-4 text-muted-foreground" />
          </TooltipTrigger>
          <TooltipContent side="bottom">Switch Dojo</TooltipContent>
        </Tooltip>
        <PopoverContent
          ref={popup}
          // A row focused within shows its action in place of its phase, so a click that opens the
          // menu focuses the menu itself; the keyboard still lands on the first row.
          initialFocus={(openType) => (openType === "keyboard" ? true : popup.current)}
          aria-label="Dojos"
          side="bottom"
          align="start"
          className="w-[300px] gap-0 rounded-xl p-1.5"
        >
          <DojoSwitcherMenu
            dojos={dojos}
            current={dojo?.id ?? null}
            rowAction={rowAction}
            onPick={() => setOpen(false)}
            onNewDojo={newDojo}
            onSettings={() => {
              setOpen(false);
              setSettingsPanel(toggle);
            }}
          />
        </PopoverContent>
      </Popover>
      <SwitcherBadge waiting={waiting} />
    </div>
  );
}

function DojoFace({ dojo }: { dojo: Dojo }) {
  return (
    <>
      <Monogram id={dojo.id} name={dojo.name} />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 block text-sm leading-[1.3] font-semibold">{dojo.name}</span>
        <span className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
          <TurnMarker turn={dojo.turn} />
          <span className="truncate">
            {PHASE_NAMES[dojo.phase]}, {dojo.turn === "tutor" ? "tutor is working" : "your turn"}
          </span>
        </span>
      </span>
    </>
  );
}

function NewDojoFace() {
  return (
    <>
      <span className="grid size-9 flex-none place-items-center rounded-[10px] bg-muted text-muted-foreground">
        <PlusIcon aria-hidden="true" className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">New Dojo</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">Pick a topic to start</span>
      </span>
    </>
  );
}

// No app menu item owns ⌘N, so the renderer sees the key.
function useNewDojoShortcut() {
  const navigate = useNavigate();
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isShortcut(event, "n") || !event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.shiftKey) return;
      event.preventDefault();
      if (!event.repeat) void navigate({ to: "/" });
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navigate]);
}
