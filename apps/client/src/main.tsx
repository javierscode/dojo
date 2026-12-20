import { QueryClient } from "@tanstack/react-query";
import { createHashHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import * as ManagedRuntime from "effect/ManagedRuntime";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { appLayer } from "./infrastructure/app.layer";
import { routeTree } from "./routeTree.gen";

// The built renderer loads from file://, where only the hash survives a reload.
const router = createRouter({
  routeTree,
  history: createHashHistory(),
  context: { runtime: ManagedRuntime.make(appLayer), queryClient: new QueryClient() },
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

const root = document.getElementById("root");
if (root === null) throw new Error("index.html has no #root element");

createRoot(root).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
