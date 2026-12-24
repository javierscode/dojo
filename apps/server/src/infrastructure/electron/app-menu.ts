import type * as Api from "@dojo/api-schema";
import { Effect, type ManagedRuntime } from "effect";
import type { MenuItemConstructorOptions } from "electron";
import { ClientEventRepository } from "../../domain/repositories/client-event.repository";

/** The window Edit › Undo acts on: the focused one, if any. */
export type FocusedWindow = () => { readonly webContents: { undo(): void } } | null;

/**
 * The macOS app menu. Dojo › Settings… (⌘,) asks the renderer to toggle Settings, and Edit › Undo
 * (⌘Z) undoes in the focused window and asks the renderer to undo too.
 */
export const appMenuTemplate = (
  runtime: ManagedRuntime.ManagedRuntime<ClientEventRepository, never>,
  focusedWindow: FocusedWindow,
): Array<MenuItemConstructorOptions> => [
  {
    label: "Dojo",
    submenu: [
      { role: "about" },
      { type: "separator" },
      {
        label: "Settings…",
        // A menu accelerator may take its key before the renderer sees it, so the renderer acts
        // on this event, not on the keydown.
        accelerator: "CmdOrCtrl+,",
        click: () => void runtime.runPromise(publishApp({ _tag: "SettingsToggleRequested" })),
      },
      { type: "separator" },
      { role: "services" },
      { type: "separator" },
      { role: "hide" },
      { role: "hideOthers" },
      { role: "unhide" },
      { type: "separator" },
      { role: "quit" },
    ],
  },
  {
    label: "Edit",
    submenu: [
      {
        // The undo role's accelerator would take ⌘Z without the renderer hearing of it, and the
        // archive toast undoes on it too. A click from code passes no window, so the focused one
        // is looked up.
        id: "undo",
        label: "Undo",
        accelerator: "CmdOrCtrl+Z",
        click: () => {
          focusedWindow()?.webContents.undo();
          void runtime.runPromise(publishApp({ _tag: "UndoRequested" }));
        },
      },
      { role: "redo" },
      { type: "separator" },
      { role: "cut" },
      { role: "copy" },
      { role: "paste" },
      { role: "pasteAndMatchStyle" },
      { role: "delete" },
      { role: "selectAll" },
    ],
  },
  { role: "viewMenu" },
  { role: "windowMenu" },
];

const publishApp = (event: Api.SettingsToggleRequestedDto | Api.UndoRequestedDto) =>
  ClientEventRepository.use((events) => events.publish("app", event)).pipe(
    Effect.catchTags({
      InfrastructureException: (error) =>
        Effect.logError(`Publishing ${event._tag} failed`, error.cause),
    }),
  );
