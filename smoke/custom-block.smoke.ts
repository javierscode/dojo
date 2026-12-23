import { appendFile, readdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { type ElectronApplication, expect, type Locator, type Page } from "@playwright/test";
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

  test("should bring an answer block back with its answer and state after a reload", async () => {
    // Given
    const { app, window, userData } = await launchApp({ env: { DOJO_FAKE_PROVIDER: "1" } });

    try {
      await publishLesson(window);
      await appendFile(await lessonFile(userData), RESTORING_BLOCK);
      await window.reload();
      await openLesson(window);
      const block = window.frameLocator('iframe[title="Interactive: order"]');
      await expect(block.locator("#seen")).toHaveText('{"answer":null,"state":null}');
      await block.getByRole("button", { name: "Answer" }).click();
      const panel = window.getByRole("main").locator('[data-slot="practice-panel"]', {
        has: window.locator('iframe[title="Interactive: order"]'),
      });
      await expect(panel.locator('[data-slot="practice-panel-head"]')).toContainText("Answered");
      // The state is saved once the block pauses, so the reload waits for it.
      await expect
        .poll(async () => {
          const progress = JSON.parse(await readFile(await progressFile(userData), "utf8"));
          return { answer: progress.answers.order, state: progress.uiState.order };
        })
        .toEqual({ answer: { value: [3, 1, 0, 2] }, state: { step: 2 } });

      // When
      await window.reload();
      await openLesson(window);

      // Then
      await expect(block.locator("#seen")).toHaveText('{"answer":[3,1,0,2],"state":{"step":2}}');
    } finally {
      await app.close();
      await rm(userData, { recursive: true, force: true });
    }
  });

  test("should open a block's web link in the system browser, keeping the block", async () => {
    // Given
    const { app, window, userData } = await launchApp({ env: { DOJO_FAKE_PROVIDER: "1" } });

    try {
      await recordOpenExternal(app);
      await publishLesson(window);
      await appendFile(await lessonFile(userData), LINKING_BLOCK);
      await window.reload();
      await openLesson(window);
      const block = window.frameLocator('iframe[title="Interactive: docs"]');

      // When
      await block.getByRole("link", { name: "Docs" }).click();

      // Then
      await expect.poll(() => openExternalCalls(app)).toEqual(["https://example.com/docs"]);
      await expect(block.getByRole("link", { name: "Docs" })).toBeVisible();
    } finally {
      await app.close();
      await rm(userData, { recursive: true, force: true });
    }
  });

  test("should answer the app's shortcuts with the focus in a block", async () => {
    // Given
    const { app, window, userData } = await launchApp({ env: { DOJO_FAKE_PROVIDER: "1" } });

    try {
      await publishLesson(window);
      await appendFile(await lessonFile(userData), SLIDER_BLOCK);
      await window.reload();
      await openLesson(window);
      const slider = window
        .frameLocator('iframe[title="Interactive: rate"]')
        .getByRole("slider", { name: "Rate" });
      await slider.click();
      await expect(slider).toBeFocused();

      // When
      await slider.press("Meta+Enter");

      // Then
      await expect(window.getByRole("alertdialog", { name: "Finish lesson 1?" })).toBeVisible();
    } finally {
      await app.close();
      await rm(userData, { recursive: true, force: true });
    }
  });
});

const SLIDER_BLOCK = [
  "",
  "```custom id=rate",
  '<input type="range" aria-label="Rate">',
  "```",
  "",
].join("\n");

const LINKING_BLOCK = [
  "",
  "```custom id=docs",
  '<p><a href="https://example.com/docs">Docs</a></p>',
  "```",
  "",
].join("\n");

// Playwright's evaluate runs in a fresh scope, so the recorder lives on main's globalThis, and no
// browser opens.
const recordOpenExternal = (electronApp: ElectronApplication): Promise<void> =>
  electronApp.evaluate(({ shell }) => {
    const calls: Array<string> = [];
    Object.assign(globalThis, { openExternalCalls: calls });
    shell.openExternal = async (url: string) => {
      calls.push(url);
    };
  });

const openExternalCalls = (electronApp: ElectronApplication): Promise<Array<string>> =>
  electronApp.evaluate(
    () => (globalThis as unknown as { openExternalCalls: Array<string> }).openExternalCalls,
  );

// Reads what it starts with as its script runs, as the prototype's blocks do, and records an answer
// and a state on a click.
const RESTORING_BLOCK = [
  "",
  "```custom id=order answer",
  '<p id="seen"></p>',
  '<button id="answer">Answer</button>',
  "<script>",
  '  document.getElementById("seen").textContent = JSON.stringify({ answer: dojo.answer, state: dojo.state });',
  '  document.getElementById("answer").onclick = () => {',
  "    dojo.setAnswer([3, 1, 0, 2]);",
  "    dojo.setState({ step: 2 });",
  "  };",
  "</script>",
  "```",
  "",
].join("\n");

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

async function progressFile(userData: string): Promise<string> {
  const root = join(userData, "dojos");
  const [id] = await readdir(root);
  if (id === undefined) throw new Error("No Dojo was created");
  return join(root, id, ".dojo", "lessons", "0001-reading-your-starter.json");
}

async function openLesson(window: Page) {
  await window.getByRole("list", { name: "Lessons" }).getByRole("link", { name: /^1\b/ }).click();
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
