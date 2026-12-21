import { Tooltip, TooltipContent, TooltipTrigger } from "@dojo/ui/components/tooltip";
import { useNavigate } from "@tanstack/react-router";
import { ArchiveIcon } from "lucide-react";
import { useCallback, useEffect, useRef } from "react";
import { useSetToast, useToast } from "../../../application/contexts/toast/toast.context";
import { useRestoreDojo } from "../../../application/mutations/dojo/use-restore-dojo.mutation";
import { useUndoRequested } from "../../../application/subscriptions/app/use-undo-requested.subscription";
import { dismiss } from "../../../domain/states/toast.state";
import { isShortcut } from "../../lib/shortcut";

export type ArchiveToastProps = {
  /** The app menu sends Edit › Undo for ⌘Z, so the key itself is left to it. */
  nativeMenu: boolean;
};

const SHOWN_MS = 6000;

/** The Dojo just archived, with Undo, by click, ⌘Z or Edit › Undo, for 6 seconds. */
export function ArchiveToast({ nativeMenu }: ArchiveToastProps) {
  const toast = useToast((toast) => toast);
  const setToast = useSetToast();
  const { mutate: restore } = useRestoreDojo();
  const navigate = useNavigate();
  const undo = useCallback(() => {
    if (toast.status !== "archived") return;
    setToast(dismiss(toast));
    restore(toast.dojoId, {
      onSuccess: () => {
        if (toast.movedAway)
          void navigate({ to: "/dojos/$dojoId/", params: { dojoId: toast.dojoId } });
      },
    });
  }, [toast, setToast, restore, navigate]);
  useEffect(() => {
    if (toast.status !== "archived") return;
    const hide = setTimeout(() => setToast(dismiss(toast)), SHOWN_MS);
    return () => clearTimeout(hide);
  }, [toast, setToast]);
  const typed = useTypedSince(toast.status === "archived" ? toast : null);
  // Archiving the open Dojo moves the focus into the next one's composer, where ⌘Z still undoes
  // the archive; once the learner typed since the toast showed, ⌘Z in a text field undoes the
  // typing instead.
  const undoFrom = useCallback(
    (target: EventTarget | null) => {
      if (typed.current && isEditable(target)) return false;
      undo();
      return true;
    },
    [typed, undo],
  );
  const onUndoRequested = useCallback(() => undoFrom(document.activeElement), [undoFrom]);
  const shown = toast.status === "archived";
  useUndoShortcut(shown && !nativeMenu ? undoFrom : null);
  useUndoRequested(shown ? onUndoRequested : null);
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

// Whether the learner typed anywhere since `shown` appeared.
function useTypedSince(shown: object | null) {
  const typed = useRef(false);
  useEffect(() => {
    typed.current = false;
    if (shown === null) return;
    const onBeforeInput = (event: InputEvent) => {
      // Edit › Undo replays the window's own undo, which is no typing.
      if (!event.inputType.startsWith("history")) typed.current = true;
    };
    window.addEventListener("beforeinput", onBeforeInput, true);
    return () => window.removeEventListener("beforeinput", onBeforeInput, true);
  }, [shown]);
  return typed;
}

// Without the app menu, as in a browser or a test, the renderer sees ⌘Z itself.
function useUndoShortcut(undoFrom: ((target: EventTarget | null) => boolean) | null) {
  useEffect(() => {
    if (undoFrom === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isShortcut(event, "z") || !event.metaKey || event.repeat) return;
      if (event.shiftKey || event.altKey || event.ctrlKey) return;
      if (undoFrom(event.target)) event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undoFrom]);
}

function isEditable(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.tagName === "INPUT" || target.tagName === "TEXTAREA")
  );
}
