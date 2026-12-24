export type SettingsPanelMode = "first-run" | "settings" | "reconnect";

export type SettingsPanelState = { status: "closed" } | { status: "open"; mode: SettingsPanelMode };

export const initialSettingsPanel: SettingsPanelState = { status: "closed" };

export const open =
  (mode: SettingsPanelMode) =>
  (panel: SettingsPanelState): SettingsPanelState =>
    panel.status === "open" && panel.mode === mode ? panel : { status: "open", mode };

// The first run and a reconnect have no way out but a connection, so neither close nor toggle
// leaves them.
export const close = (panel: SettingsPanelState): SettingsPanelState =>
  panel.status === "open" && (panel.mode === "first-run" || panel.mode === "reconnect")
    ? panel
    : { status: "closed" };

export const toggle = (panel: SettingsPanelState): SettingsPanelState =>
  panel.status === "closed" ? { status: "open", mode: "settings" } : close(panel);

export const finishFirstRun = (panel: SettingsPanelState): SettingsPanelState =>
  panel.status === "open" && panel.mode === "first-run" ? { status: "closed" } : panel;

// Only a reconnect is done once a check passes; the first run still waits for Continue.
export const checkPassed = (panel: SettingsPanelState): SettingsPanelState =>
  panel.status === "open" && panel.mode === "reconnect" ? { status: "closed" } : panel;
