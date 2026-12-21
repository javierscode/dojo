import { Tooltip, TooltipContent, TooltipTrigger } from "@dojo/ui/components/tooltip";
import { ArchiveIcon } from "lucide-react";
import { useCallback, useEffect } from "react";
import { useSetToast, useToast } from "../../../application/contexts/toast/toast.context";
import { useRestoreDojo } from "../../../application/mutations/dojo/use-restore-dojo.mutation";
import { dismiss } from "../../../domain/states/toast.state";

export type ArchiveToastProps = Record<string, never>;

const SHOWN_MS = 6000;

/** The Dojo just archived, with Undo, by click or ⌘Z, for 6 seconds. */
export function ArchiveToast(_props: ArchiveToastProps) {
  const toast = useToast((toast) => toast);
  const setToast = useSetToast();
  const restore = useRestoreDojo();
  const undo = useCallback(() => {
    if (toast.status !== "archived") return;
    setToast(dismiss(toast));
    restore.mutate(toast.dojoId);
  }, [toast, setToast, restore]);
  useEffect(() => {
    if (toast.status !== "archived") return;
    const hide = setTimeout(() => setToast(dismiss(toast)), SHOWN_MS);
    return () => clearTimeout(hide);
  }, [toast, setToast]);
  useUndoShortcut(toast.status === "archived" ? undo : null);
  switch (toast.status) {
    case "hidden":
      return null;
    case "archived":
      return (
        <div
          role="status"
          className="fixed bottom-3 left-3 z-40 flex w-[224px] items-center gap-2 rounded-xl bg-foreground px-3 py-2.5 text-[13px] text-background shadow-[0_10px_30px_rgb(0_0_0/0.25)]"
        >
          <ArchiveIcon aria-hidden="true" className="size-4 flex-none opacity-70" />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{toast.name}</span>
            <span className="block text-xs opacity-70">Archived</span>
          </span>
          <Tooltip>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  onClick={undo}
                  className="font-semibold text-[color-mix(in_srgb,var(--primary)_55%,var(--background))] dark:text-primary-foreground"
                />
              }
            >
              Undo
            </TooltipTrigger>
            <TooltipContent side="top">Undo (⌘Z)</TooltipContent>
          </Tooltip>
        </div>
      );
  }
}

// In a text field ⌘Z undoes the typing, as the learner expects there, not the archive.
function useUndoShortcut(undo: (() => void) | null) {
  useEffect(() => {
    if (undo === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "KeyZ" || !event.metaKey) return;
      if (event.shiftKey || event.altKey || event.ctrlKey || isEditable(event.target)) return;
      event.preventDefault();
      if (!event.repeat) undo();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undo]);
}

function isEditable(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.tagName === "INPUT" || target.tagName === "TEXTAREA")
  );
}
