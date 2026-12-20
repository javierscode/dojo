import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./smoke",
  testMatch: "*.smoke.ts",
  fullyParallel: true,
  forbidOnly: !!process.env["CI"],
  reporter: "list",
});
