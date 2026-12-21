import type { DojoId } from "@dojo/api-schema";
import { Kbd } from "@dojo/ui/components/kbd";
import { cn } from "@dojo/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { ChevronDownIcon, ChevronRightIcon, PlusIcon, SettingsIcon } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import type { Dojo } from "../../../domain/entities/dojo.entity";
import { PHASE_NAMES } from "./DojoStatus";
import { Monogram } from "./Monogram";
import { TurnMarker } from "./TurnMarker";

export type DojoSwitcherMenuProps = {
  /** Every Dojo, newest first, the archived ones included. */
  dojos: ReadonlyArray<Dojo>;
  current: DojoId;
  /** What a row shows in place of its phase while hovered or focused within. */
  rowAction?: ((dojo: Dojo) => ReactNode) | undefined;
  /** Called once a row is picked, so the menu can close. */
  onPick: () => void;
  onNewDojo: () => void;
  onSettings: () => void;
};

/** The active Dojos with their phase and turn, the archived ones folded away, then the actions. */
export function DojoSwitcherMenu({
  dojos,
  current,
  rowAction,
  onPick,
  onNewDojo,
  onSettings,
}: DojoSwitcherMenuProps) {
  const active = dojos.filter((dojo) => !dojo.archived);
  const archived = dojos.filter((dojo) => dojo.archived);
  return (
    <>
      <ul aria-label="Active Dojos" className="space-y-0.5">
        {active.map((dojo) => (
          <ActiveRow
            key={dojo.id}
            dojo={dojo}
            current={dojo.id === current}
            action={rowAction?.(dojo)}
            onPick={onPick}
          />
        ))}
      </ul>
      <Separator />
      <ArchivedGroup dojos={archived} rowAction={rowAction} />
      <Separator />
      <MenuButton icon={<PlusIcon />} label="New Dojo" shortcut="⌘N" onClick={onNewDojo} />
      <MenuButton icon={<SettingsIcon />} label="Settings" shortcut="⌘," onClick={onSettings} />
    </>
  );
}

type ActiveRowProps = { dojo: Dojo; current: boolean; action: ReactNode; onPick: () => void };

function ActiveRow({ dojo, current, action, onPick }: ActiveRowProps) {
  const hasAction = action !== undefined && action !== null;
  return (
    <li className="group relative">
      <Link
        to="/dojos/$dojoId/"
        params={{ dojoId: dojo.id }}
        // The open Dojo stays where the learner is in it.
        onClick={(event) => {
          if (current) event.preventDefault();
          onPick();
        }}
        aria-current={current ? "page" : undefined}
        className={cn(
          "flex h-9 items-center gap-2.5 rounded-md pr-1.5 pl-2",
          current ? "bg-sidebar-accent" : "hover:bg-sidebar-accent/60",
        )}
      >
        <Monogram id={dojo.id} name={dojo.name} className={ROW_MONOGRAM} />
        <span
          className={cn("flex-1 truncate text-[13.5px]", current ? "font-semibold" : "font-medium")}
        >
          {dojo.name}
        </span>
        <span
          className={cn(
            "ml-auto flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground",
            hasAction && "group-focus-within:invisible group-hover:invisible",
          )}
        >
          {PHASE_NAMES[dojo.phase]}
          <TurnMarker turn={dojo.turn} />
        </span>
      </Link>
      {hasAction ? <RowAction>{action}</RowAction> : null}
    </li>
  );
}

type ArchivedGroupProps = {
  dojos: ReadonlyArray<Dojo>;
  rowAction?: ((dojo: Dojo) => ReactNode) | undefined;
};

function ArchivedGroup({ dojos, rowAction }: ArchivedGroupProps) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const Chevron = open ? ChevronDownIcon : ChevronRightIcon;
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((open) => !open)}
        className="flex h-7 items-center gap-1.5 pl-2 text-xs font-medium text-muted-foreground hover:text-foreground"
      >
        <Chevron aria-hidden="true" className="size-3" />
        Archived
        <span className="font-normal tabular-nums">{dojos.length}</span>
      </button>
      {open ? (
        <ul id={listId} aria-label="Archived Dojos" className="mt-0.5 space-y-0.5">
          {dojos.map((dojo) => {
            const action = rowAction?.(dojo);
            return (
              <li
                key={dojo.id}
                className="group relative flex h-8 items-center gap-2.5 rounded-md pr-1.5 pl-2 text-muted-foreground hover:bg-sidebar-accent/60"
              >
                <Monogram
                  id={dojo.id}
                  name={dojo.name}
                  className="size-[18px] rounded-[5px] text-[10px] opacity-60"
                />
                <span className="flex-1 truncate text-[13px]">{dojo.name}</span>
                {action !== undefined && action !== null ? <RowAction>{action}</RowAction> : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

// Sits over the row's right end, outside its link, so the action is a control of its own.
function RowAction({ children }: { children: ReactNode }) {
  return (
    <span className="absolute inset-y-0 right-1.5 hidden items-center group-focus-within:flex group-hover:flex">
      {children}
    </span>
  );
}

type MenuButtonProps = { icon: ReactNode; label: string; shortcut: string; onClick: () => void };

function MenuButton({ icon, label, shortcut, onClick }: MenuButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-[13px] hover:bg-sidebar-accent/60 [&_svg]:size-4 [&_svg]:text-muted-foreground"
    >
      {icon}
      {label}
      <Kbd className="ml-auto">{shortcut}</Kbd>
    </button>
  );
}

function Separator() {
  return <div aria-hidden="true" className="-mx-1.5 my-1.5 border-t" />;
}

const ROW_MONOGRAM = "size-[22px] rounded-md text-xs";
