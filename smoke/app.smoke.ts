import { rm } from "node:fs/promises";
import { expect } from "@playwright/test";
import { launchApp, test } from "./launch-app";

test.describe("Dojo", () => {
  test("should open one window on the launcher", async ({ executablePath }) => {
    // Given
    const { app, window, userData } = await launchApp({ executablePath });

    try {
      // When
      const heading = window.getByRole("heading", { name: "What do you want to learn?" });

      // Then
      await expect(heading).toBeVisible();
      await expect(window).toHaveTitle("Dojo");
      expect(app.windows()).toHaveLength(1);
    } finally {
      await app.close();
      await rm(userData, { recursive: true, force: true });
    }
  });

  test("should keep its data in the temporary folder", async ({ executablePath }) => {
    // Given
    const { app, userData } = await launchApp({ executablePath });

    try {
      // When
      const appUserData = await app.evaluate(({ app }) => app.getPath("userData"));
      const appName = await app.evaluate(({ app }) => app.getName());

      // Then
      expect(appUserData).toEqual(userData);
      // The name picks the default data folder, so the learner's Dojos live in "Dojo".
      expect(appName).toEqual("Dojo");
    } finally {
      await app.close();
      await rm(userData, { recursive: true, force: true });
    }
  });
});
