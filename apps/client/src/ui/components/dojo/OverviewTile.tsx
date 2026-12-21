import { cn } from "@dojo/ui/lib/utils";
import { type AnimationEventHandler, type ReactNode, useId } from "react";

export type OverviewTileProps = {
  title: ReactNode;
  /** Beside the title, such as "See all" or what the tutor is doing. */
  aside?: ReactNode;
  /** A tile whose file doesn't exist yet, which says what is coming. */
  waiting?: boolean;
  /** Rings the tile once, to show where something just went. */
  flash?: boolean;
  onFlashEnd?: () => void;
  className?: string;
  children: ReactNode;
};

/** One of the Overview's tiles, named by its title. */
export function OverviewTile({
  title,
  aside,
  waiting = false,
  flash = false,
  onFlashEnd,
  className,
  children,
}: OverviewTileProps) {
  const titleId = useId();
  const onAnimationEnd: AnimationEventHandler = (event) => {
    if (event.target === event.currentTarget) onFlashEnd?.();
  };
  return (
    <section
      aria-labelledby={titleId}
      data-flash={flash ? "" : undefined}
      onAnimationEnd={flash ? onAnimationEnd : undefined}
      className={cn(
        "rounded-(--radius) px-5 py-[18px]",
        waiting
          ? "border border-dashed"
          : "bg-[color-mix(in_srgb,var(--primary)_5%,var(--background))]",
        className,
      )}
    >
      <div className="mb-2.5 flex items-center justify-between gap-2 text-[13px]">
        <h2
          id={titleId}
          className={cn(
            "flex items-center gap-2 font-semibold",
            waiting ? "text-muted-foreground" : "text-primary",
          )}
        >
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}
