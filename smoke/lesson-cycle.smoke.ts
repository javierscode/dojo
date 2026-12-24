import { rm } from "node:fs/promises";
import { expect, type Locator, type Page } from "@playwright/test";
import { launchApp, test } from "./launch-app";

test.describe("Finishing a lesson", () => {
  // The provider fake is read only by the unpackaged app.
  test.skip(({ executablePath }) => executablePath !== undefined);

  test("should send the answers and show the review once the learner confirms", async () => {
    // Given
    const { app, window, userData } = await launchApp({ env: { DOJO_FAKE_PROVIDER: "1" } });

    try {
      await publishLesson(window);
      const main = window.getByRole("main");
      await main.getByRole("button", { name: "Mix the dough while it peaks" }).click();
      const answer = main.getByRole("textbox", { name: "Your answer" });
      await answer.fill("A sharp, sour smell");

      // When
      await answer.press("Meta+Enter");
      await window
        .getByRole("alertdialog", { name: "Finish lesson 1?" })
        .getByRole("button", { name: "I'm done" })
        .click();

      // Then
      await expect(main.getByText("Your tutor is reviewing your answers")).toBeVisible();
      // Quitting while the tutor works asks the learner first, which would hold up the close.
      const chat = window.getByRole("complementary", { name: "Chat" });
      const log = chat.getByRole("log", { name: "Conversation" });
      await expect(log.getByText("Noted.")).toBeVisible();
      await expect(log.getByText("Lesson 1 finished", { exact: true })).toBeVisible();
      await expect(log.getByText("Feedback saved", { exact: true })).toBeVisible();
      await expect(log.getByText("The learner finished lesson")).toHaveCount(0);
      await expect(chat.getByText("Your turn")).toBeVisible();
      // By now the conversation outgrows the column, and the thread follows it to the bottom.
      await expect(log.locator(":scope > *").last()).toBeInViewport();
    } finally {
      await app.close();
      await rm(userData, { recursive: true, force: true });
    }
  });

  test("should show the tutor's feedback and open the next lesson as being agreed", async () => {
    // Given
    const { app, window, userData } = await launchApp({ env: { DOJO_FAKE_PROVIDER: "1" } });

    try {
      await publishLesson(window);
      const main = window.getByRole("main");
      const chat = window.getByRole("complementary", { name: "Chat" });
      await main.getByRole("button", { name: "Mix the dough while it peaks" }).click();
      const answer = main.getByRole("textbox", { name: "Your answer" });
      await answer.fill("A sharp, sour smell");
      await answer.press("Meta+Enter");
      await window
        .getByRole("alertdialog", { name: "Finish lesson 1?" })
        .getByRole("button", { name: "I'm done" })
        .click();
      await expect(main.locator('[data-slot="block-footer"]')).toHaveText([
        "Correct. You mixed it at its peak.",
        "Partial. Sour, yes: vinegary is the word.",
      ]);
      const next = main.getByRole("button", { name: "Next lesson" });
      await expect(next).toBeEnabled();

      // When
      await next.click();

      // Then
      await expect(window.getByRole("heading", { level: 1, name: "Being agreed" })).toBeVisible();
      await expect(main.getByText("Lesson 2", { exact: true })).toBeVisible();
      await expect(main.getByText("Written once you agree.")).toBeVisible();
      await expect(
        window.getByRole("list", { name: "Lessons" }).getByRole("link", { name: "2 Being agreed" }),
      ).toBeVisible();
      const log = chat.getByRole("log", { name: "Conversation" });
      const proposal = log.getByText(FAKE_NEXT_PROPOSAL, { exact: true });
      // Quitting while the tutor works asks the learner first, which would hold up the close.
      await expect(proposal).toBeVisible();
      // Lesson 1's session, summing up included, folds into the row above the next one's.
      await expect(
        log.getByRole("button", { name: /^Lesson 1 conversation · \d+ messages$/ }),
      ).toBeVisible();
      await expect(log.getByText("Noted.", { exact: true })).toHaveCount(0);
      await expect(chat.getByText("Your turn")).toBeVisible();
      await expect(proposal).toBeInViewport();
    } finally {
      await app.close();
      await rm(userData, { recursive: true, force: true });
    }
  });
});

const FAKE_NEXT_PROPOSAL = "Your records say shaping is next. Shall we start there?";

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
