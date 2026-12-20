import type * as Api from "@dojo/api-schema";
import { Effect, type ManagedRuntime } from "effect";
import type { MenuItemConstructorOptions } from "electron";
import { ClientEventRepository } from "../../domain/repositories/client-event.repository";

/** The macOS app menu, with Dojo › Settings… (⌘,) asking the renderer to toggle Settings. */
export const appMenuTemplate = (
  runtime: ManagedRuntime.ManagedRuntime<ClientEventRepository, never>,
): Array<MenuItemConstructorOptions> => [
  {
    label: "Dojo",
    submenu: [
      { role: "about" },
      { type: "separator" },
      {
        label: "Settings…",
        // The accelerator takes ⌘, before the renderer sees the key, so the renderer listens
        // for this event instead.
        accelerator: "CmdOrCtrl+,",
        click: () => void runtime.runPromise(requestSettingsToggle),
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
  { role: "editMenu" },
  { role: "viewMenu" },
  { role: "windowMenu" },
];

const requestSettingsToggle = ClientEventRepository.use((events) =>
  events.publish("app", {
    _tag: "SettingsToggleRequested",
  } satisfies Api.SettingsToggleRequestedDto),
).pipe(
  Effect.catchTags({
    InfrastructureException: (error) => Effect.logError("Settings toggle failed", error.cause),
  }),
);
