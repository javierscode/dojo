import type { DojoId } from "@dojo/api-schema";
import { cn } from "@dojo/ui/lib/utils";
import type { CSSProperties } from "react";

export type MonogramProps = { id: DojoId; name: string; className?: string };

/** The Dojo's first letter on a tile in a hue of its own, so each Dojo reads as a place. */
export function Monogram({ id, name, className }: MonogramProps) {
  return (
    <span
      aria-hidden="true"
      style={{ "--hue": hue(id) } as CSSProperties}
      className={cn(
        "grid size-9 flex-none place-items-center rounded-[10px] text-lg font-[650] tracking-[-0.01em]",
        "bg-[oklch(0.92_0.05_var(--hue))] text-[oklch(0.42_0.13_var(--hue))]",
        "dark:bg-[oklch(0.34_0.07_var(--hue))] dark:text-[oklch(0.9_0.08_var(--hue))]",
        className,
      )}
    >
      {firstLetter(name)}
    </span>
  );
}

function hue(id: DojoId): number {
  return Number.parseInt(id.slice(0, 8), 16) % 360;
}

// Spread by code point, so a name that starts with an emoji keeps it whole.
function firstLetter(name: string): string {
  return ([...name][0] ?? "").toLocaleUpperCase();
}
