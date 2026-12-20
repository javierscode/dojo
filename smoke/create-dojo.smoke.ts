import { readdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { expect } from "@playwright/test";
import { launchApp, test } from "./launch-app";

test.describe("Creating a Dojo", () => {
  // The provider fake is read only by the unpackaged app.
  test.skip(({ executablePath }) => executablePath !== undefined);

  test("should write the Dojo's folder and stream the tutor's reply into its interview", async () => {
    // Given
    const { app, window, userData } = await launchApp({ env: { DOJO_FAKE_PROVIDER: "1" } });

    try {
      const panel = window.getByRole("region", { name: "Connect Claude" });
      await panel.getByRole("radio", { name: "Claude Code login" }).click();
      await panel.getByRole("button", { name: "Continue" }).click();
      const box = window.getByRole("textbox", { name: "What do you want to learn?" });
      await box.fill("Sourdough");

      // When
      await box.press("Enter");

      // Then
      await expect(window.getByRole("textbox", { name: "Message your tutor" })).toBeVisible();
      await expect(window.getByText("Hi! What do you want to learn this for?")).toBeVisible();
      const [id] = await readdir(join(userData, "dojos"));
      const file = JSON.parse(
        await readFile(join(userData, "dojos", id ?? "", ".dojo", "dojo.json"), "utf8"),
      ) as { topic: unknown };
      expect(file.topic).toEqual("Sourdough");
    } finally {
      await app.close();
      await rm(userData, { recursive: true, force: true });
    }
  });
});
