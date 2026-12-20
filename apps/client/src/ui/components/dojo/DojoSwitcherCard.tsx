import type { Dojo } from "../../../domain/entities/dojo.entity";
import { PHASE_NAMES } from "./DojoStatus";
import { Monogram } from "./Monogram";
import { TurnMarker } from "./TurnMarker";

export type DojoSwitcherCardProps = { dojo: Dojo };

/** The open Dojo at the head of the sidebar; plan 09 turns it into the switcher's menu button. */
export function DojoSwitcherCard({ dojo }: DojoSwitcherCardProps) {
  return (
    <div className="px-3 pb-4">
      <div className="flex w-full items-center gap-3 rounded-xl bg-card px-2 py-2.5 shadow-[0_0_0_1px_var(--sidebar-border),0_1px_2px_rgb(0_0_0/0.04)]">
        <Monogram id={dojo.id} name={dojo.name} />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 block text-sm leading-[1.3] font-semibold">
            {dojo.name}
          </span>
          <span className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
            <TurnMarker turn={dojo.turn} />
            <span className="truncate">
              {PHASE_NAMES[dojo.phase]}, {dojo.turn === "tutor" ? "tutor is working" : "your turn"}
            </span>
          </span>
        </span>
      </div>
    </div>
  );
}
