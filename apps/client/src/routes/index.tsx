import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  component: LauncherPage,
});

function LauncherPage() {
  return (
    <main>
      <h1>What do you want to learn?</h1>
    </main>
  );
}
