import type { ConnectionMethod } from "@dojo/api-schema";
import type { SettingsPanelMode } from "./settings-panel.state";

export type ConnectionCheckFailure = "invalid-key" | "no-login" | "unreachable";

export type ConnectionCheckState =
  | { status: "unchecked" }
  | { status: "passed"; method: ConnectionMethod; switched: boolean }
  | { status: "failed"; method: ConnectionMethod; reason: ConnectionCheckFailure };

export const initialConnectionCheck: ConnectionCheckState = { status: "unchecked" };

// A passing check puts its method in use, so in Settings it is a switch when another was in use.
export const checkPassed =
  (
    method: ConnectionMethod,
    context: { mode: SettingsPanelMode; inUse: ConnectionMethod | null },
  ) =>
  (_check: ConnectionCheckState): ConnectionCheckState => ({
    status: "passed",
    method,
    switched: context.mode === "settings" && context.inUse !== method,
  });

export const checkFailed =
  (method: ConnectionMethod, reason: ConnectionCheckFailure) =>
  (_check: ConnectionCheckState): ConnectionCheckState => ({ status: "failed", method, reason });

export const canContinue = (check: ConnectionCheckState, selected: ConnectionMethod | null) =>
  check.status === "passed" && check.method === selected;
