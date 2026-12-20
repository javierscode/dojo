import { TooltipProvider } from "@dojo/ui/components/tooltip";
import { createRootRoute, Outlet } from "@tanstack/react-router";
import { useLayoutEffect } from "react";
import { SelectiveProvider } from "react-selective-context";
import { LayoutContext } from "../application/contexts/layout/layout.context";
import { initialLayout } from "../domain/states/layout.state";
import "../styles.css";

export const Route = createRootRoute({
  component: RootLayout,
});

function RootLayout() {
  useSystemAppearance();
  return (
    <SelectiveProvider context={LayoutContext} initialState={initialLayout}>
      <TooltipProvider delay={450}>
        <Outlet />
      </TooltipProvider>
    </SelectiveProvider>
  );
}

function useSystemAppearance() {
  // A layout effect sets the class before the first paint, so a dark system never flashes light.
  useLayoutEffect(() => {
    const dark = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => document.documentElement.classList.toggle("dark", dark.matches);
    apply();
    dark.addEventListener("change", apply);
    return () => dark.removeEventListener("change", apply);
  }, []);
}
