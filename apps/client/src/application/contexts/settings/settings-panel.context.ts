import {
  createContextSelector,
  createContextSetter,
  createSelectiveContext,
} from "react-selective-context";
import type { SettingsPanelState } from "../../../domain/states/settings-panel.state";

export const SettingsPanelContext = createSelectiveContext<SettingsPanelState>();

export const useSettingsPanel = createContextSelector(SettingsPanelContext);

export const useSetSettingsPanel = createContextSetter(SettingsPanelContext);
