import { DojoId } from "@dojo/api-schema";
import { createFileRoute, Outlet } from "@tanstack/react-router";
import * as Schema from "effect/Schema";
import { useDojo } from "../application/queries/dojo/use-dojo.query";
import { useDojoEvents } from "../application/subscriptions/session/use-dojo-events.subscription";
import { DojoSwitcherCard } from "../ui/components/dojo/DojoSwitcherCard";
import { AppShell } from "../ui/components/shell/AppShell";

export const Route = createFileRoute("/dojos/$dojoId")({
  component: DojoLayout,
});

function DojoLayout() {
  const { dojoId } = Route.useParams();
  // An id that fails to decode is a Dojo that doesn't exist.
  const id = Schema.is(DojoId)(dojoId) ? dojoId : null;
  useDojoEvents(id);
  const { data: dojo } = useDojo(id);
  if (dojo === null) {
    return (
      <AppShell sidebar={null}>
        <p className="grid h-full place-items-center text-sm text-muted-foreground">
          This Dojo doesn't exist.
        </p>
      </AppShell>
    );
  }
  return (
    <AppShell sidebar={dojo === undefined ? null : <DojoSwitcherCard dojo={dojo} />}>
      <Outlet />
    </AppShell>
  );
}
