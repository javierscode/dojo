import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "../ui/components/shell/AppShell";

export const Route = createFileRoute("/")({
  component: LauncherPage,
});

function LauncherPage() {
  return (
    <AppShell sidebar={null}>
      <div className="grid min-h-full place-items-center px-10 py-16">
        <div className="w-full max-w-[600px]">
          <h1 className="font-serif text-[34px] leading-tight">What do you want to learn?</h1>
        </div>
      </div>
    </AppShell>
  );
}
