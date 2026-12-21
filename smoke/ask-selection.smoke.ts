import { rm } from "node:fs/promises";
import { expect, type Locator, type Page } from "@playwright/test";
import { launchApp, test } from "./launch-app";

test.describe("Asking about a selection", () => {
  // The provider fake is read only by the unpackaged app.
  test.skip(({ executablePath }) => executablePath !== undefined);

  for (const [width, height] of [
    [1280, 800],
    [1440, 900],
  ] as const)
    test(`should ask about the whole paragraph a triple-click selects, at ${width}×${height}`, async () => {
      // Given
      const { app, window, userData } = await launchApp({ env: { DOJO_FAKE_PROVIDER: "1" } });

      try {
        await app.evaluate(
          ({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0]?.setContentSize(...size),
          [width, height] as const,
        );
        await publishLesson(window);

        // When
        await paragraph(window).click({ clickCount: 3 });
        await window.getByRole("button", { name: /^Ask about this/ }).click();

        // Then
        await expectTokenTooltip(window, WHOLE_PARAGRAPH);
      } finally {
        await app.close();
        await rm(userData, { recursive: true, force: true });
      }
    });

  test("should ask about the whole paragraph a triple-click on its formula selects", async () => {
    // Given
    const { app, window, userData } = await launchApp({ env: { DOJO_FAKE_PROVIDER: "1" } });

    try {
      await publishLesson(window);

      // When
      await paragraph(window).locator(".katex-html").click({ clickCount: 3 });
      await window.getByRole("button", { name: /^Ask about this/ }).click();

      // Then
      await expectTokenTooltip(window, WHOLE_PARAGRAPH);
    } finally {
      await app.close();
      await rm(userData, { recursive: true, force: true });
    }
  });

  test("should ask about the whole paragraph a triple-click selects after a double-click", async () => {
    // Given
    const { app, window, userData } = await launchApp({ env: { DOJO_FAKE_PROVIDER: "1" } });

    try {
      await publishLesson(window);
      // A word selected before leaves an offer the triple-click must replace.
      await paragraph(window).dblclick();

      // When
      await paragraph(window).click({ clickCount: 3 });
      await window.getByRole("button", { name: /^Ask about this/ }).click();

      // Then
      await expectTokenTooltip(window, WHOLE_PARAGRAPH);
    } finally {
      await app.close();
      await rm(userData, { recursive: true, force: true });
    }
  });
});

const WHOLE_PARAGRAPH =
  "Lesson 1, text: A starter is ready when its yeast is at its most active. Feed it, then watch it rise: its volume $V(t)$ grows until the flour runs out, and then it falls.";

function paragraph(window: Page) {
  return window.getByRole("main").locator("p", { hasText: "A starter is ready when its yeast" });
}

// Hovers the composer's only token until its tooltip shows `text`. The window is a real one, so the
// OS cursor can send it a pointerleave that closes the tooltip; hovering again reopens it.
async function expectTokenTooltip(window: Page, text: string) {
  const token = window
    .getByRole("complementary", { name: "Chat" })
    .getByRole("textbox", { name: "Message your tutor" })
    .locator('[data-slot="passage-token"]');
  await expect(token).toHaveCount(1);
  const tooltip = window.locator('[data-slot="tooltip-content"]');
  await expect(async () => {
    await token.hover();
    await expect(tooltip).toHaveText(text, { timeout: 1000 });
  }).toPass();
}

// Walks the fake tutor from the first message to lesson 1, published.
async function publishLesson(window: Page) {
  const panel = window.getByRole("region", { name: "Connect Claude" });
  await panel.getByRole("radio", { name: "Claude Code login" }).click();
  await panel.getByRole("button", { name: "Continue" }).click();
  const box = window.getByRole("textbox", { name: "What do you want to learn?" });
  await box.fill("Sourdough");
  await box.press("Enter");
  await expect(window.getByText("Hi! What do you want to learn this for?")).toBeVisible();
  await say(window, "Go on", "I saved your mission. Next, I look for resources.");
  // Saving the mission moves the conversation to the chat column; typing during the move would
  // land in the composer leaving the centre.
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
  await say(chat, "Yes, write it", "Lesson 1 is ready. Work through it, then press I'm done.");
  await expect(window.getByRole("main").getByText("End of lesson 1")).toBeVisible();
}

async function say(chat: Page | Locator, text: string, reply: string) {
  const composer = chat.getByRole("textbox", { name: "Message your tutor" });
  await composer.fill(text);
  await composer.press("Enter");
  await expect(chat.getByRole("log", { name: "Conversation" }).getByText(reply)).toBeVisible();
}
