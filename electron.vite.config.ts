import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "electron-vite";

const server = resolve(import.meta.dirname, "apps/server");
const client = resolve(import.meta.dirname, "apps/client");

export default defineConfig({
  main: {
    build: {
      rolldownOptions: {
        input: { index: resolve(server, "src/main.ts") },
      },
    },
  },
  preload: {
    build: {
      // A sandboxed preload cannot require node_modules, so its dependencies are bundled.
      externalizeDeps: false,
      rolldownOptions: {
        input: { index: resolve(server, "src/preload.ts") },
      },
    },
  },
  renderer: {
    root: client,
    build: {
      rolldownOptions: {
        input: { index: resolve(client, "index.html") },
      },
    },
    plugins: [
      tanstackRouter({
        target: "react",
        autoCodeSplitting: true,
        routesDirectory: resolve(client, "src/routes"),
        generatedRouteTree: resolve(client, "src/routeTree.gen.ts"),
        routeFileIgnorePattern: "\\.test\\.tsx$",
      }),
      react(),
      tailwindcss(),
    ],
  },
});
