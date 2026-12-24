import { Kbd } from "@dojo/ui/components/kbd";
import { PlusIcon } from "lucide-react";
import { useDojos } from "../../../application/queries/dojo/use-dojos.query";

/** Holds the switcher's place until there is a Dojo to switch to. */
export function NewDojoCard() {
  const { data: empty } = useDojos((dojos) => dojos.length === 0);
  return (
    <div className="px-3 pb-4">
      <div className="flex w-full items-center gap-3 rounded-xl border border-dashed px-2 py-2.5">
        <span className="grid size-9 flex-none place-items-center rounded-[10px] bg-muted text-muted-foreground">
          <PlusIcon className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">New Dojo</span>
          {empty === true ? (
            <span className="mt-0.5 block text-xs text-muted-foreground">No Dojos yet</span>
          ) : null}
          <span className="mt-0.5 block text-xs text-muted-foreground">Pick a topic to start</span>
        </span>
        <Kbd>⌘N</Kbd>
      </div>
    </div>
  );
}
