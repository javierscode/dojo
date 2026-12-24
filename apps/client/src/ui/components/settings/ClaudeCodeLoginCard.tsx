import { Button } from "@dojo/ui/components/button";
import { CircleAlertIcon, CircleCheckIcon } from "lucide-react";
import type { ConnectionCheckState } from "../../../domain/states/connection-check.state";

export type ClaudeCodeLoginCardProps = {
  /** The last connection check, which concerns this card only when its method is the login. */
  check: ConnectionCheckState;
  /** The login in use stopped working, and no check has run since. */
  expired: boolean;
  checking: boolean;
  onCheckAgain: () => void;
};

export function ClaudeCodeLoginCard({
  check,
  expired,
  checking,
  onCheckAgain,
}: ClaudeCodeLoginCardProps) {
  if (check.status === "passed" && check.method === "claude-code") {
    return (
      <p
        role="status"
        className="mt-3 flex items-center gap-2 text-sm font-medium text-(--success-ink)"
      >
        <CircleCheckIcon className="size-4" />
        Found on this Mac
      </p>
    );
  }
  if (check.status === "failed" && check.method === "claude-code") {
    return (
      <div className="mt-3 text-sm">
        <p
          role="status"
          className="flex items-start gap-2 font-medium text-(--destructive-ink) [&_svg]:mt-0.5"
        >
          <CircleAlertIcon className="size-4 shrink-0" />
          {check.reason === "no-login" ? (
            <span>
              No Claude Code login on this Mac. Open Terminal, run{" "}
              <code className="rounded bg-muted px-1 font-mono text-[12.5px]">claude</code> and sign
              in, then check again.
            </span>
          ) : (
            <span>Dojo couldn't look for a Claude Code login. Try again.</span>
          )}
        </p>
        <Button
          type="button"
          variant="outline"
          className="mt-2"
          disabled={checking}
          onClick={onCheckAgain}
        >
          Check again
        </Button>
      </div>
    );
  }
  if (expired) {
    return (
      <div className="mt-3 text-sm">
        <p role="status" className="flex items-center gap-2 font-medium text-(--destructive-ink)">
          <CircleAlertIcon className="size-4 shrink-0" />
          The login on this Mac has expired
        </p>
        <p className="mt-1 text-muted-foreground">
          Open Terminal, run{" "}
          <code className="rounded bg-muted px-1 font-mono text-[12.5px]">claude</code> and sign in
          again, then check.
        </p>
        <Button
          type="button"
          variant="outline"
          className="mt-2"
          disabled={checking}
          onClick={onCheckAgain}
        >
          Check again
        </Button>
      </div>
    );
  }
  if (checking) {
    return (
      <p role="status" className="mt-3 text-sm text-muted-foreground">
        Looking for a Claude Code login on this Mac…
      </p>
    );
  }
  return null;
}
