import { ManagedRuntime, SubscriptionRef } from "effect";
import type { MenuItemConstructorOptions } from "electron";
import { describe, expect, it } from "vitest";
import * as InMemoryClientEventRepository from "../repositories/client-event/in-memory-client-event.repository";
import { appMenuTemplate } from "./app-menu";

describe("appMenuTemplate", () => {
  describe("given Dojo › Settings…", () => {
    it("should publish a settings toggle on the app topic when clicked", async () => {
      // Given
      const runtime = ManagedRuntime.make(InMemoryClientEventRepository.layer);
      const settings = findItem(appMenuTemplate(runtime), "Dojo", "Settings…");

      // When
      await click(settings);

      // Then
      const published = await runtime.runPromise(
        InMemoryClientEventRepository.InMemoryClientEventStore.use((store) =>
          SubscriptionRef.get(store.published),
        ),
      );
      expect({ accelerator: settings.accelerator, published }).toEqual({
        accelerator: "CmdOrCtrl+,",
        published: [{ topic: "app", event: { _tag: "SettingsToggleRequested" } }],
      });
    });
  });
});

function findItem(
  template: ReadonlyArray<MenuItemConstructorOptions>,
  menu: string,
  item: string,
): MenuItemConstructorOptions {
  const submenu = template.find((entry) => entry.label === menu)?.submenu;
  const found = Array.isArray(submenu)
    ? (submenu as ReadonlyArray<MenuItemConstructorOptions>).find((entry) => entry.label === item)
    : undefined;
  if (found === undefined) throw new Error(`No ${menu} › ${item} in the app menu`);
  return found;
}

// Electron passes the item, the window and the keyboard event; the click reads none of them.
async function click(item: MenuItemConstructorOptions) {
  (item.click as (() => void) | undefined)?.();
  // The publish runs on the runtime, so the test lets it settle.
  await new Promise((resolve) => setTimeout(resolve, 0));
}
