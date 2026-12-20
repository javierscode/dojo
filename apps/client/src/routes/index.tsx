import { createFileRoute } from "@tanstack/react-router";
import { Launcher } from "../ui/components/launcher/Launcher";
import { AppShell } from "../ui/components/shell/AppShell";

export const Route = createFileRoute("/")({
  component: LauncherPage,
});

function LauncherPage() {
  return (
    <AppShell sidebar={null}>
      <Launcher />
    </AppShell>
  );
}
