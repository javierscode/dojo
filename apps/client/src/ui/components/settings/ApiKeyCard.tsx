import type { DefaultError } from "@tanstack/react-query";
import { Button } from "@dojo/ui/components/button";
import { Input } from "@dojo/ui/components/input";
import { CircleAlertIcon, CircleCheckIcon, ExternalLinkIcon } from "lucide-react";
import { useApiKeyForm } from "../../../application/forms/connection/use-api-key.form";
import type { ConnectionCheckState } from "../../../domain/states/connection-check.state";

export type ApiKeyCardProps = {
  /** The last check of the API key, from this form or from re-applying the stored key. */
  check: ConnectionCheckState;
  /** The key in use stopped working, and no check has run since. */
  rejected: boolean;
  onSaved: () => void;
  onFailed: (error: DefaultError) => void;
};

export function ApiKeyCard({ check, rejected, onSaved, onFailed }: ApiKeyCardProps) {
  const form = useApiKeyForm({ onSaved, onFailed });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <div className="mt-3 flex gap-2">
        <form.Field name="key">
          {(field) => (
            <Input
              type="password"
              aria-label="API key"
              placeholder="sk-ant-…"
              autoComplete="off"
              spellCheck={false}
              value={field.state.value}
              onChange={(event) => field.handleChange(event.target.value)}
              onBlur={field.handleBlur}
            />
          )}
        </form.Field>
        <form.Subscribe selector={(state) => !state.canSubmit || state.isSubmitting}>
          {(disabled) => (
            <Button type="submit" variant="outline" disabled={disabled}>
              Check key
            </Button>
          )}
        </form.Subscribe>
      </div>
      <CheckResult check={check} rejected={rejected} />
    </form>
  );
}

function CheckResult({ check, rejected }: { check: ConnectionCheckState; rejected: boolean }) {
  if (check.status === "passed" && check.method === "api-key") {
    return (
      <p
        role="status"
        className="mt-2 flex items-center gap-2 text-sm font-medium text-(--success-ink)"
      >
        <CircleCheckIcon className="size-4" />
        The key works. Saved encrypted on this Mac.
      </p>
    );
  }
  return (
    <>
      {rejected ? (
        <p
          role="status"
          className="mt-2 flex items-center gap-2 text-sm font-medium text-(--destructive-ink)"
        >
          <CircleAlertIcon className="size-4" />
          The API key was rejected
        </p>
      ) : null}
      {check.status === "failed" && check.method === "api-key" ? (
        <p
          role="status"
          className="mt-2 flex items-center gap-2 text-sm font-medium text-(--destructive-ink)"
        >
          <CircleAlertIcon className="size-4" />
          {check.reason === "invalid-key"
            ? "The key didn't work. Check it and try again."
            : "Dojo couldn't check the key. Try again."}
        </p>
      ) : null}
      <a
        href="https://console.anthropic.com/settings/keys"
        target="_blank"
        rel="noreferrer"
        className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-primary"
      >
        Get a key in the Anthropic Console
        <ExternalLinkIcon className="size-3.5" />
      </a>
    </>
  );
}
