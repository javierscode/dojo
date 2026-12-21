import { Window } from "happy-dom";
import { afterEach, describe, expect, it } from "vitest";
import { BLOCK_BRIDGE_SCRIPT } from "./block-bridge.script";

const pages: Array<Window> = [];

afterEach(async () => {
  await Promise.all(pages.splice(0).map((page) => page.happyDOM.close()));
});

describe("BLOCK_BRIDGE_SCRIPT", () => {
  describe("given a block whose script throws", () => {
    it("should post the uncaught error as the block's error", async () => {
      // Given
      const html = `<script>throw new ReferenceError("STEPS is not defined");</script>`;

      // When
      const posted = await openBlock(html);

      // Then
      expect(posted.filter(notHeight)).toEqual([
        { dojo: "error", message: "ReferenceError: STEPS is not defined" },
      ]);
    });
  });

  describe("given a block that asks about something", () => {
    it("should post the text dojo.ask is given", async () => {
      // Given
      const html = `<script>dojo.ask("¿Por qué crece al doble?");</script>`;

      // When
      const posted = await openBlock(html);

      // Then
      expect(posted.filter(notHeight)).toEqual([{ dojo: "ask", text: "¿Por qué crece al doble?" }]);
    });
  });
});

// The block's page as main serves it, scripts and all, in a window that is its own parent, so what
// the bridge posts to the lesson arrives at the page itself.
async function openBlock(html: string): Promise<ReadonlyArray<unknown>> {
  const page = new Window({
    settings: {
      enableJavaScriptEvaluation: true,
      suppressInsecureJavaScriptEnvironmentWarning: true,
    },
  });
  pages.push(page);
  const posted: Array<unknown> = [];
  page.addEventListener("message", (event) => posted.push((event as unknown as MessageEvent).data));
  page.document.write(
    `<!doctype html><html><head><script>${BLOCK_BRIDGE_SCRIPT}</script></head><body>${html}</body></html>`,
  );
  await page.happyDOM.waitUntilComplete();
  return posted;
}

function notHeight(message: unknown): boolean {
  return (message as { readonly dojo: string }).dojo !== "height";
}
