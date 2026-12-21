import { Button } from "@dojo/ui/components/button";
import { Kbd } from "@dojo/ui/components/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@dojo/ui/components/tooltip";
import { cn } from "@dojo/ui/lib/utils";
import { PanelLeftIcon, PanelRightIcon } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { useLayout, useSetLayout } from "../../../application/contexts/layout/layout.context";
import { useSettingsPanel } from "../../../application/contexts/settings/settings-panel.context";
import { toggleChat, toggleSidebar } from "../../../domain/states/layout.state";
import { SettingsPanel } from "../settings/SettingsPanel";

export type AppShellProps = {
  sidebar: ReactNode;
  title?: ReactNode;
  children: ReactNode;
  chat?: ReactNode;
  /** What the chat's bar shows on its left, beside its toggle. */
  chatHeader?: ReactNode;
};

export function AppShell({ sidebar, title, children, chat, chatHeader }: AppShellProps) {
  const sidebarShown = useLayout((layout) => layout.sidebar === "shown");
  const chatShown = useLayout((layout) => layout.chat === "shown");
  const settingsMode = useSettingsPanel((panel) => (panel.status === "open" ? panel.mode : null));
  const setLayout = useSetLayout();
  const hasChat = chat !== undefined;
  const settingsOpen = settingsMode !== null;
  useSideShortcuts(hasChat);

  const columns = `${sidebarShown ? "248px" : "0px"} minmax(0, 1fr) ${settingsOpen ? "400px" : hasChat && chatShown ? "360px" : "0px"}`;

  return (
    <div
      className="grid h-dvh grid-rows-[minmax(0,1fr)] bg-background text-foreground transition-[grid-template-columns] duration-200 ease-out motion-reduce:transition-none *:min-w-0 *:overflow-hidden"
      style={{ gridTemplateColumns: columns }}
    >
      {/* A hidden side stays mounted, so its scroll and drafts survive, but leaves the tab order and the accessibility tree. */}
      <nav aria-label="Sidebar" aria-hidden={!sidebarShown} inert={!sidebarShown}>
        <div className="flex h-full w-[248px] flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground">
          <div className="flex h-[52px] shrink-0 items-center justify-end px-3 [-webkit-app-region:drag]">
            <SideToggle
              label="Hide sidebar"
              shortcut="⌘B"
              icon={<PanelLeftIcon />}
              onClick={() => setLayout(toggleSidebar)}
            />
          </div>
          <div className="min-h-0 flex-1 overflow-auto">{sidebar}</div>
        </div>
      </nav>

      <div className="grid grid-rows-[52px_minmax(0,1fr)]">
        {/* 84px clears the traffic lights of the hiddenInset title bar. */}
        <header
          className={cn(
            "flex items-center justify-between gap-3 pr-3 [-webkit-app-region:drag]",
            sidebarShown ? "pl-4" : "pl-[84px]",
          )}
        >
          <div className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
            {sidebarShown ? null : (
              <SideToggle
                label="Show sidebar"
                shortcut="⌘B"
                icon={<PanelLeftIcon />}
                onClick={() => setLayout(toggleSidebar)}
              />
            )}
            {title}
          </div>
          {hasChat && !chatShown && !settingsOpen ? (
            <SideToggle
              label="Show chat"
              shortcut="⌥⌘B"
              icon={<PanelRightIcon />}
              onClick={() => setLayout(toggleChat)}
            />
          ) : null}
        </header>
        <main className="overflow-auto">{children}</main>
      </div>

      {/* Settings takes the chat's place while open, and the chat stays mounted underneath. */}
      <div>
        {hasChat ? (
          <aside
            aria-label="Chat"
            aria-hidden={!chatShown}
            inert={!chatShown}
            hidden={settingsOpen}
            className="h-full"
          >
            <div className="flex h-full w-[360px] flex-col border-l bg-background">
              <div className="flex h-[52px] shrink-0 items-center justify-between gap-3 px-4 [-webkit-app-region:drag]">
                <div data-slot="chat-header" className="flex min-w-0 items-center gap-3">
                  {chatHeader}
                </div>
                <SideToggle
                  label="Hide chat"
                  shortcut="⌥⌘B"
                  icon={<PanelRightIcon />}
                  onClick={() => setLayout(toggleChat)}
                />
              </div>
              <div className="min-h-0 flex-1">{chat}</div>
            </div>
          </aside>
        ) : null}
        {/* Keyed by mode, so a reconnect opened over Settings starts with no check behind it. */}
        {settingsMode !== null ? <SettingsPanel key={settingsMode} mode={settingsMode} /> : null}
      </div>
    </div>
  );
}

type SideToggleProps = {
  label: string;
  shortcut: string;
  icon: ReactNode;
  onClick: () => void;
};

function SideToggle({ label, shortcut, icon, onClick }: SideToggleProps) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={label}
            onClick={onClick}
            className="text-muted-foreground [-webkit-app-region:no-drag]"
          />
        }
      >
        {icon}
      </TooltipTrigger>
      <TooltipContent side="bottom">
        {label}
        <Kbd>{shortcut}</Kbd>
      </TooltipContent>
    </Tooltip>
  );
}

function useSideShortcuts(hasChat: boolean) {
  const setLayout = useSetLayout();
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // code, not key: ⌥ turns the B key into "∫".
      if (event.code !== "KeyB" || !event.metaKey || event.ctrlKey || event.shiftKey) return;
      if (event.altKey && !hasChat) return;
      event.preventDefault();
      if (event.repeat) return;
      setLayout(event.altKey ? toggleChat : toggleSidebar);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hasChat, setLayout]);
}
