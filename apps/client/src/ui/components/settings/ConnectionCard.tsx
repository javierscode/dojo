import type * as Api from "@dojo/api-schema";
import { RadioGroupItem } from "@dojo/ui/components/radio-group";
import { cn } from "@dojo/ui/lib/utils";
import { useId, type ReactNode } from "react";

export type ConnectionCardProps = {
  method: Api.ConnectionMethod;
  icon: ReactNode;
  title: string;
  description: string;
  inUse: boolean;
  selected: boolean;
  /** The method's check, shown while the card is selected. */
  children?: ReactNode;
};

export function ConnectionCard({
  method,
  icon,
  title,
  description,
  inUse,
  selected,
  children,
}: ConnectionCardProps) {
  const titleId = useId();
  const inUseId = useId();
  const descriptionId = useId();

  return (
    <div
      className={cn(
        "rounded-lg bg-card px-4 py-3.5 ring-1 ring-border transition-shadow",
        selected ? "ring-2 ring-primary" : "hover:ring-primary/40",
      )}
    >
      <label className="flex cursor-pointer gap-3">
        <RadioGroupItem
          value={method}
          aria-labelledby={inUse ? `${titleId} ${inUseId}` : titleId}
          aria-describedby={descriptionId}
          className="mt-0.5"
        />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-[15px] font-medium [&_svg]:size-4 [&_svg]:text-muted-foreground">
            {icon}
            <span id={titleId}>{title}</span>
            {inUse ? (
              <span
                id={inUseId}
                className="ml-auto rounded-full bg-[color-mix(in_srgb,var(--success-ink)_12%,transparent)] px-[7px] py-px text-[11px] font-semibold text-(--success-ink)"
              >
                In use
              </span>
            ) : null}
          </span>
          <span id={descriptionId} className="mt-0.5 block text-sm text-muted-foreground">
            {description}
          </span>
        </span>
      </label>
      {selected && children !== undefined ? <div className="pl-7">{children}</div> : null}
    </div>
  );
}
