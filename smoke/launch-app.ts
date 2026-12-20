import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { _electron, type ElectronApplication, type Page } from "@playwright/test";

export const launchApp = async (
  options: { env?: Record<string, string> } = {},
): Promise<{ app: ElectronApplication; window: Page; userData: string }> => {
  const userData = await mkdtemp(join(tmpdir(), "dojo-smoke-"));
  const app = await _electron.launch({
    args: ["."],
    // Playwright replaces the environment instead of extending it.
    env: { ...inheritedEnv(), ...options.env, DOJO_USER_DATA: userData },
  });
  const window = await app.firstWindow();
  return { app, window, userData };
};

const inheritedEnv = (): Record<string, string> =>
  Object.fromEntries(
    Object.entries(process.env).filter(
      (entry): entry is [string, string] => entry[1] !== undefined,
    ),
  );
