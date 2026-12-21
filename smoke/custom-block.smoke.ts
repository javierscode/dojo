import { appendFile, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { expect, type Locator, type Page } from "@playwright/test";
import { launchApp, test } from "./launch-app";

test.describe("Custom blocks", () => {
  // The provider fake is read only by the unpackaged app.
  test.skip(({ executablePath }) => executablePath !== undefined);

  test("should run a block that draws with a library from a CDN, sized to it", async () => {
    // Given
    const { app, window, userData } = await launchApp({ env: { DOJO_FAKE_PROVIDER: "1" } });
    const appErrors: Array<string> = [];
    window.on("console", (message) => {
      if (message.type() === "error" && !message.location().url.startsWith("dojo-block:"))
        appErrors.push(message.text());
    });

    try {
      await publishLesson(window);
      // The fake tutor's lesson has no custom block, so the published file gains a figure that
      // draws with Rough.js from jsDelivr, and an answer block.
      await appendFile(await lessonFile(userData), CUSTOM_BLOCKS);

      // When
      await window.reload();
      await window
        .getByRole("list", { name: "Lessons" })
        .getByRole("link", { name: /^1\b/ })
        .click();

      // Then
      const main = window.getByRole("main");
      const figure = main.locator('iframe[title="Interactive: rise"]');
      // A frame shows once its block reports a height; its skeleton holds the place until then.
      await expect(figure).toBeVisible({ timeout: 15_000 });
      await expect(main.locator('iframe[title="Interactive: order"]')).toBeVisible();
      await expect.poll(async () => (await figure.boundingBox())?.height).toBeGreaterThan(40);
      expect(appErrors.filter((text) => text.includes("Content Security Policy"))).toEqual([]);
    } finally {
      await app.close();
      await rm(userData, { recursive: true, force: true });
    }
  });
});

const CUSTOM_BLOCKS = [
  "",
  "```custom id=rise",
  '<script src="https://cdn.jsdelivr.net/npm/roughjs@4.6.6/bundled/rough.js"></script>',
  "<script>",
  '  const canvas = document.createElement("canvas");',
  "  canvas.width = 320;",
  "  canvas.height = 160;",
  "  rough.canvas(canvas).rectangle(10, 10, 300, 140);",
  "  document.body.append(canvas);",
  "</script>",
  "```",
  "",
  "```custom id=order answer",
  "<p>Put the steps in order.</p>",
  "```",
  "",
].join("\n");

// The smoke's only Dojo, whose folder is named by its id.
async function lessonFile(userData: string): Promise<string> {
  const root = join(userData, "dojos");
  const [id] = await readdir(root);
  if (id === undefined) throw new Error("No Dojo was created");
  return join(root, id, "lessons", "0001-reading-your-starter.md");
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
