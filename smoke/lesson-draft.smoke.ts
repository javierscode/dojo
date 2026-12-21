import { rm } from "node:fs/promises";
import { expect, type Locator, type Page } from "@playwright/test";
import { launchApp, test } from "./launch-app";

const WRITING = "Your tutor is writing. You can answer once it is published.";

test.describe("Writing a lesson", () => {
  // The provider fake is read only by the unpackaged app.
  test.skip(({ executablePath }) => executablePath !== undefined);

  test("should build the draft up block by block, then publish it", async () => {
    // Given
    const { app, window, userData } = await launchApp({ env: { DOJO_FAKE_PROVIDER: "1" } });

    try {
      const panel = window.getByRole("region", { name: "Connect Claude" });
      await panel.getByRole("radio", { name: "Claude Code login" }).click();
      await panel.getByRole("button", { name: "Continue" }).click();
      const box = window.getByRole("textbox", { name: "What do you want to learn?" });
      await box.fill("Sourdough");
      await box.press("Enter");
      await expect(window.getByText("Hi! What do you want to learn this for?")).toBeVisible();
      await say(window, "Go on", "I saved your mission. Next, I look for resources.");
      // Saving the mission moves the conversation to the chat column; typing during the move
      // would land in the composer leaving the centre.
      const chat = window.getByRole("complementary", { name: "Chat" });
      for (const reply of [
        "I found a few sources.",
        "I noted that you already feed a starter.",
        "I wrote a cheat sheet on reading your starter.",
        "Shall I write it?",
      ])
        await say(chat, "Go on", reply);
      await window
        .getByRole("list", { name: "Lessons" })
        .getByRole("link", { name: "1 Being agreed" })
        .click();
      await expect(window.getByRole("heading", { level: 1, name: "Being agreed" })).toBeVisible();

      // When
      await send(chat, "Yes, write it");

      // Then
      const main = window.getByRole("main");
      const blocks = main.locator('[data-slot="draft-block"]');
      for (const count of [1, 2, 3]) {
        await expect(blocks).toHaveCount(count);
        await expect(main.getByText(WRITING)).toBeVisible();
      }
      await expect(
        main.getByText("Tell when your starter is ready to mix, by sight and smell."),
      ).toBeVisible();
      await expect(main.getByText(WRITING)).toHaveCount(0);
      await expect(main.getByRole("heading", { level: 1 })).toHaveText("Reading your starter");
    } finally {
      await app.close();
      await rm(userData, { recursive: true, force: true });
    }
  });
});

async function send(chat: Page | Locator, text: string) {
  const composer = chat.getByRole("textbox", { name: "Message your tutor" });
  await composer.fill(text);
  await composer.press("Enter");
}

async function say(chat: Page | Locator, text: string, reply: string) {
  await send(chat, text);
  await expect(chat.getByRole("log", { name: "Conversation" }).getByText(reply)).toBeVisible();
}
