import type { DojoId } from "@dojo/api-schema";

/** `movedAway` is set when the learner left the archived Dojo's page, which Undo goes back to. */
export type ToastState =
  | { readonly status: "hidden" }
  | {
      readonly status: "archived";
      readonly dojoId: DojoId;
      readonly name: string;
      readonly movedAway: boolean;
    };

export const initialToast: ToastState = { status: "hidden" };

/** One toast at a time: a later archive replaces the toast before it. */
export const showArchived =
  (
    dojo: { readonly id: DojoId; readonly name: string },
    options: { readonly movedAway: boolean },
  ) =>
  (_toast: ToastState): ToastState => ({
    status: "archived",
    dojoId: dojo.id,
    name: dojo.name,
    movedAway: options.movedAway,
  });

// Only the toast that was shown goes, so the timer of one replaced never hides the next.
export const dismiss =
  (shown: ToastState) =>
  (toast: ToastState): ToastState =>
    toast === shown ? initialToast : toast;

// Restored from the menu, the Dojo has nothing left to undo.
export const restored =
  (id: DojoId) =>
  (toast: ToastState): ToastState =>
    toast.status === "archived" && toast.dojoId === id ? initialToast : toast;
