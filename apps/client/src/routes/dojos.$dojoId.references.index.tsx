import { createFileRoute } from "@tanstack/react-router";

// The sidebar links here already; the view itself comes with the next tasks of this plan.
export const Route = createFileRoute("/dojos/$dojoId/references/")({
  component: () => null,
});
