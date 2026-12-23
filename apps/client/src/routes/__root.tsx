import { TooltipProvider } from "@dojo/ui/components/tooltip";
import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createRootRouteWithContext,
  Outlet,
  useNavigate,
  useRouterState,
} from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { SelectiveProvider } from "react-selective-context";
import { type AppRuntime, RuntimeProvider } from "../application/contexts/app/runtime.context";
import {
  type UnsentMessages,
  UnsentMessagesContext,
} from "../application/contexts/dojo/unsent-messages.context";
import { LayoutContext } from "../application/contexts/layout/layout.context";
import { BlockHeightsContext } from "../application/contexts/lesson/block-heights.context";
import {
  type UnsentAnswers,
  UnsentAnswersContext,
  type UnsentBlockAnswers,
  UnsentBlockAnswersContext,
} from "../application/contexts/lesson/unsent-answers.context";
import {
  SettingsPanelContext,
  useSetSettingsPanel,
} from "../application/contexts/settings/settings-panel.context";
import { ToastContext } from "../application/contexts/toast/toast.context";
import { useConnection } from "../application/queries/connection/use-connection.query";
import { useDojos } from "../application/queries/dojo/use-dojos.query";
import { useAppEvents } from "../application/subscriptions/app/use-app-events.subscription";
import type { Dojo } from "../domain/entities/dojo.entity";
import { initialBlockHeights } from "../domain/states/block-heights.state";
import { initialLayout } from "../domain/states/layout.state";
import { initialSettingsPanel, open } from "../domain/states/settings-panel.state";
import { initialToast } from "../domain/states/toast.state";
import { ArchiveToast } from "../ui/components/dojo/ArchiveToast";
import "../styles.css";

// The entry passes the runtime and the query client in, so a page test can pass ones over fakes.
// `nativeMenu` says the app menu runs above the renderer and sends Edit › Undo for ⌘Z.
export type RouterContext = { runtime: AppRuntime; queryClient: QueryClient; nativeMenu?: boolean };

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
});

function RootLayout() {
  const { runtime, queryClient, nativeMenu = false } = Route.useRouteContext();
  const [unsent] = useState<UnsentMessages>(() => new Map());
  const [unsentAnswers] = useState<UnsentAnswers>(() => new Map());
  const [unsentBlockAnswers] = useState<UnsentBlockAnswers>(() => new Map());
  useSystemAppearance();
  return (
    <RuntimeProvider value={runtime}>
      <QueryClientProvider client={queryClient}>
        <SelectiveProvider context={LayoutContext} initialState={initialLayout}>
          <SelectiveProvider context={SettingsPanelContext} initialState={initialSettingsPanel}>
            <SelectiveProvider context={ToastContext} initialState={initialToast}>
              <SelectiveProvider context={UnsentMessagesContext} initialState={unsent}>
                <SelectiveProvider context={UnsentAnswersContext} initialState={unsentAnswers}>
                  <SelectiveProvider
                    context={UnsentBlockAnswersContext}
                    initialState={unsentBlockAnswers}
                  >
                    <SelectiveProvider
                      context={BlockHeightsContext}
                      initialState={initialBlockHeights}
                    >
                      <TooltipProvider delay={450}>
                        <AppFrame nativeMenu={nativeMenu} />
                      </TooltipProvider>
                    </SelectiveProvider>
                  </SelectiveProvider>
                </SelectiveProvider>
              </SelectiveProvider>
            </SelectiveProvider>
          </SelectiveProvider>
        </SelectiveProvider>
      </QueryClientProvider>
    </RuntimeProvider>
  );
}

// The hooks that need the providers above run here, below them.
function AppFrame({ nativeMenu }: { nativeMenu: boolean }) {
  useAppEvents();
  useFirstRun();
  useOpenNewestDojo();
  return (
    <>
      <Outlet />
      <ArchiveToast nativeMenu={nativeMenu} />
    </>
  );
}

// Only on launch: afterwards / is the launcher, which New Dojo opens.
function useOpenNewestDojo() {
  const { data: newest } = useDojos(newestActive);
  const atLauncher = useRouterState({ select: (state) => state.location.pathname === "/" });
  const navigate = useNavigate();
  const decided = useRef(false);
  useEffect(() => {
    if (decided.current || newest === undefined) return;
    decided.current = true;
    if (newest !== null && atLauncher)
      void navigate({ to: "/dojos/$dojoId/", params: { dojoId: newest }, replace: true });
  }, [newest, atLauncher, navigate]);
}

function newestActive(dojos: ReadonlyArray<Dojo>) {
  return dojos.find((dojo) => !dojo.archived)?.id ?? null;
}

// An unreadable connection.json opens the first run too: saving a key there replaces it.
function useFirstRun() {
  const { data, isError } = useConnection();
  const inUse = data?.inUse;
  const setSettingsPanel = useSetSettingsPanel();
  useEffect(() => {
    if (inUse === null || isError) setSettingsPanel(open("first-run"));
  }, [inUse, isError, setSettingsPanel]);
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
