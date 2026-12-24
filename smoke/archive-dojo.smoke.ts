import { readdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { expect } from "@playwright/test";
import { launchApp, test } from "./launch-app";

test.describe("Archiving a Dojo", () => {
  // The provider fake is read only by the unpackaged app.
  test.skip(({ executablePath }) => executablePath !== undefined);

  test("should restore the Dojo when Edit › Undo is chosen while the toast shows", async () => {
    // Given
    const { app, window, userData } = await launchApp({ env: { DOJO_FAKE_PROVIDER: "1" } });

    try {
      const panel = window.getByRole("region", { name: "Connect Claude" });
      await panel.getByRole("radio", { name: "Claude Code login" }).click();
      await panel.getByRole("button", { name: "Continue" }).click();
      await window.getByRole("textbox", { name: "What do you want to learn?" }).fill("Sourdough");
      await window.getByRole("textbox", { name: "What do you want to learn?" }).press("Enter");
      await expect(window.getByText("Hi! What do you want to learn this for?")).toBeVisible();
      const sidebar = window.getByRole("navigation", { name: "Sidebar" });
      await sidebar.getByRole("button", { name: /^Sourdough/ }).click();
      const row = window
        .getByRole("dialog", { name: "Dojos" })
        .getByRole("listitem")
        .filter({ hasText: "Sourdough" });
      await row.hover();
      await row.getByRole("button", { name: "Archive" }).click();
      const toast = window.getByRole("status").filter({ hasText: "Archived" });
      await expect(toast).toBeVisible();

      // When
      // The menu item is clicked from main, as no OS keystroke may reach the learner's own apps.
      await app.evaluate(({ Menu }) => Menu.getApplicationMenu()?.getMenuItemById("undo")?.click());

      // Then
      await expect(toast).toBeHidden();
      await expect(sidebar.getByRole("button", { name: /^Sourdough/ })).toBeVisible();
      const [id] = await readdir(join(userData, "dojos"));
      const file = JSON.parse(
        await readFile(join(userData, "dojos", id ?? "", ".dojo", "dojo.json"), "utf8"),
      ) as { archived?: boolean };
      expect(file.archived ?? false).toEqual(false);
    } finally {
      await app.close();
      await rm(userData, { recursive: true, force: true });
    }
  });
});
