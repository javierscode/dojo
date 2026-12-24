export type SettingsPanelMode = "first-run" | "settings";

export type SettingsPanelState = { status: "closed" } | { status: "open"; mode: SettingsPanelMode };

export const initialSettingsPanel: SettingsPanelState = { status: "closed" };

export const open =
  (mode: SettingsPanelMode) =>
  (panel: SettingsPanelState): SettingsPanelState =>
    panel.status === "open" && panel.mode === mode ? panel : { status: "open", mode };

// The first run has no way out but a connection, so neither close nor toggle leaves it.
export const close = (panel: SettingsPanelState): SettingsPanelState =>
  panel.status === "open" && panel.mode === "first-run" ? panel : { status: "closed" };

export const toggle = (panel: SettingsPanelState): SettingsPanelState =>
  panel.status === "closed" ? { status: "open", mode: "settings" } : close(panel);

export const finishFirstRun = (panel: SettingsPanelState): SettingsPanelState =>
  panel.status === "open" && panel.mode === "first-run" ? { status: "closed" } : panel;
