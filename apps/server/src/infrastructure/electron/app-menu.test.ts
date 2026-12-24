import { ManagedRuntime, SubscriptionRef } from "effect";
import type { MenuItemConstructorOptions } from "electron";
import { describe, expect, it } from "vitest";
import * as InMemoryClientEventRepository from "@/infrastructure/repositories/client-event/in-memory-client-event.repository";
import { appMenuTemplate } from "./app-menu";

describe("appMenuTemplate", () => {
  describe("given Dojo › Settings…", () => {
    it("should publish a settings toggle on the app topic when clicked", async () => {
      // Given
      const runtime = ManagedRuntime.make(InMemoryClientEventRepository.layer);
      const settings = findItem(appMenuTemplate(runtime, noWindow), "Dojo", "Settings…");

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

  describe("given Edit › Undo", () => {
    it("should undo in the focused window and publish an undo request on the app topic", async () => {
      // Given
      const runtime = ManagedRuntime.make(InMemoryClientEventRepository.layer);
      const window = recordingWindow();
      const undo = findItem(
        appMenuTemplate(runtime, () => window),
        "Edit",
        "Undo",
      );

      // When
      await click(undo);

      // Then
      const published = await runtime.runPromise(
        InMemoryClientEventRepository.InMemoryClientEventStore.use((store) =>
          SubscriptionRef.get(store.published),
        ),
      );
      expect({
        id: undo.id,
        accelerator: undo.accelerator,
        undone: window.undone,
        published,
      }).toEqual({
        id: "undo",
        accelerator: "CmdOrCtrl+Z",
        undone: 1,
        published: [{ topic: "app", event: { _tag: "UndoRequested" } }],
      });
    });

    it("should still publish the undo request with no window focused", async () => {
      // Given
      const runtime = ManagedRuntime.make(InMemoryClientEventRepository.layer);
      const undo = findItem(appMenuTemplate(runtime, noWindow), "Edit", "Undo");

      // When
      await click(undo);

      // Then
      const published = await runtime.runPromise(
        InMemoryClientEventRepository.InMemoryClientEventStore.use((store) =>
          SubscriptionRef.get(store.published),
        ),
      );
      expect(published).toEqual([{ topic: "app", event: { _tag: "UndoRequested" } }]);
    });
  });

  describe("given the Edit menu", () => {
    it("should keep the native editing items after Undo", () => {
      // Given
      const runtime = ManagedRuntime.make(InMemoryClientEventRepository.layer);

      // When
      const edit = appMenuTemplate(runtime, noWindow).find((entry) => entry.label === "Edit");

      // Then
      const submenu = edit?.submenu as ReadonlyArray<MenuItemConstructorOptions> | undefined;
      expect(submenu?.map((item) => item.role ?? item.type ?? item.id)).toEqual([
        "undo",
        "redo",
        "separator",
        "cut",
        "copy",
        "paste",
        "pasteAndMatchStyle",
        "delete",
        "selectAll",
      ]);
    });
  });
});

function noWindow() {
  return null;
}

function recordingWindow() {
  const window = {
    undone: 0,
    webContents: {
      undo: () => {
        window.undone += 1;
      },
    },
  };
  return window;
}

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
