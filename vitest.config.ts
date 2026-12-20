import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "server",
          environment: "node",
          include: ["apps/server/**/*.test.ts", "packages/api-schema/**/*.test.ts"],
        },
      },
      {
        test: {
          name: "client",
          environment: "happy-dom",
          include: ["apps/client/**/*.test.{ts,tsx}"],
        },
      },
    ],
  },
});
