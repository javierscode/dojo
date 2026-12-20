import { rm } from "node:fs/promises";
import { type ElectronApplication, expect, type Page } from "@playwright/test";
import { launchApp, test } from "./launch-app";

const STRICT_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-src dojo-block:; object-src 'none'; base-uri 'none'; form-action 'none'";

let app: ElectronApplication;
let page: Page;
let userData: string;

test.beforeEach(async ({ executablePath }) => {
  ({ app, window: page, userData } = await launchApp({ executablePath }));
  await page.waitForLoadState("domcontentloaded");
});

test.afterEach(async () => {
  await app.close();
  await rm(userData, { recursive: true, force: true });
});

// Playwright's evaluate runs in a fresh scope, so the recorder lives on main's globalThis.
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

test.describe("Window security", () => {
  test("should give the renderer no Node", async () => {
    // When
    const globals = await page.evaluate(() => [typeof require, typeof process]);

    // Then
    expect(globals).toEqual(["undefined", "undefined"]);
  });

  test("should carry the strict CSP in the built page", async () => {
    // When
    const csp = await page.evaluate(
      () =>
        document.querySelector<HTMLMetaElement>('meta[http-equiv="Content-Security-Policy"]')
          ?.content ?? null,
    );

    // Then
    expect(csp).toEqual(STRICT_CSP);
  });

  test("should block an injected inline script", async () => {
    // When
    const ran = await page.evaluate(() => {
      const script = document.createElement("script");
      script.textContent = "window.__ran = true";
      document.body.append(script);
      return (window as unknown as { __ran?: boolean }).__ran ?? null;
    });

    // Then
    expect(ran).toBeNull();
  });

  test("should block navigation away from the app", async () => {
    // Given
    const appUrl = page.url();

    // When
    await page.evaluate(() => {
      location.href = "https://example.com";
    });
    // No event marks a navigation that never happens, so the test waits it out.
    await page.waitForTimeout(1000);

    // Then
    expect(page.url()).toEqual(appUrl);
    expect(app.windows()).toHaveLength(1);
  });

  test("should hand web links from window.open to the system browser", async () => {
    // Given
    await recordOpenExternal(app);

    // When
    await page.evaluate(() => {
      window.open("https://example.com");
    });

    // Then
    await expect.poll(() => openExternalCalls(app)).toEqual(["https://example.com/"]);
    expect(app.windows()).toHaveLength(1);
  });

  test("should drop window.open for other schemes", async () => {
    // Given
    await recordOpenExternal(app);

    // When
    await page.evaluate(() => {
      window.open("file:///etc/passwd");
      window.open("javascript:alert(1)");
    });
    // No event marks an open that is dropped, so the test waits it out.
    await page.waitForTimeout(1000);

    // Then
    expect(await openExternalCalls(app)).toEqual([]);
    expect(app.windows()).toHaveLength(1);
  });
});
