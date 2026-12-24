import type { DojoId } from "@dojo/api-schema";
import { Tooltip, TooltipContent, TooltipTrigger } from "@dojo/ui/components/tooltip";
import { useNavigate } from "@tanstack/react-router";
import { ArchiveIcon, ArchiveRestoreIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useSetToast } from "../../../application/contexts/toast/toast.context";
import { useArchiveDojo } from "../../../application/mutations/dojo/use-archive-dojo.mutation";
import { useRestoreDojo } from "../../../application/mutations/dojo/use-restore-dojo.mutation";
import { useDojos } from "../../../application/queries/dojo/use-dojos.query";
import type { Dojo } from "../../../domain/entities/dojo.entity";
import { restored, showArchived } from "../../../domain/states/toast.state";

export type DojoRowActionProps = {
  dojo: Dojo;
  /** The open Dojo, which archiving leaves for the newest active one; null at the launcher. */
  current: DojoId | null;
};

/** A menu row's action: Archive on an active Dojo, Restore on an archived one. */
export function DojoRowAction({ dojo, current }: DojoRowActionProps) {
  const { data: dojos = [] } = useDojos();
  const archive = useArchiveDojo();
  const restore = useRestoreDojo();
  const setToast = useSetToast();
  const navigate = useNavigate();
  if (dojo.archived)
    return (
      <RowButton
        label="Restore"
        icon={<ArchiveRestoreIcon />}
        onClick={() => {
          setToast(restored(dojo.id));
          restore.mutate(dojo.id);
        }}
      />
    );
  // The row leaves the list once the archive lands and this unmounts, which drops mutate's own
  // callbacks, so what follows awaits the mutation instead.
  const archiveIt = async () => {
    await archive.mutateAsync(dojo.id);
    const movedAway = dojo.id === current;
    setToast(showArchived(dojo, { movedAway }));
    if (!movedAway) return;
    const next = dojos.find((other) => !other.archived && other.id !== dojo.id);
    await (next === undefined
      ? navigate({ to: "/" })
      : navigate({ to: "/dojos/$dojoId/", params: { dojoId: next.id } }));
  };
  // A failed archive leaves the Dojo in the list, where Archive can be tried again.
  return (
    <RowButton
      label="Archive"
      icon={<ArchiveIcon />}
      onClick={() => void archiveIt().catch(() => undefined)}
    />
  );
}

type RowButtonProps = { label: string; icon: ReactNode; onClick: () => void };

function RowButton({ label, icon, onClick }: RowButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-label={label}
            onClick={onClick}
            className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-background hover:text-foreground [&_svg]:size-4"
          />
        }
      >
        {icon}
      </TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}
