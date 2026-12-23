import { createFileRoute } from "@tanstack/react-router";
import { useDojos } from "../application/queries/dojo/use-dojos.query";
import { useDojoEvents } from "../application/subscriptions/session/use-dojo-events.subscription";
import { DojoRowAction } from "../ui/components/dojo/DojoRowAction";
import { DojoSwitcherCard } from "../ui/components/dojo/DojoSwitcherCard";
import { NewDojoCard } from "../ui/components/dojo/NewDojoCard";
import { Launcher } from "../ui/components/launcher/Launcher";
import { AppShell } from "../ui/components/shell/AppShell";

export const Route = createFileRoute("/")({
  component: LauncherPage,
});

// The switcher shows every Dojo's turn and phase, which their tutors keep moving from here too.
function LauncherPage() {
  useDojoEvents(null);
  return (
    <AppShell sidebar={<LauncherSidebar />}>
      <Launcher />
    </AppShell>
  );
}

// With any Dojo, archived ones included, the switcher reaches them from here.
function LauncherSidebar() {
  const { data: any } = useDojos((dojos) => dojos.length > 0);
  if (any !== true) return <NewDojoCard />;
  return (
    <DojoSwitcherCard
      dojo={null}
      rowAction={(row) => <DojoRowAction dojo={row} current={null} />}
    />
  );
}
