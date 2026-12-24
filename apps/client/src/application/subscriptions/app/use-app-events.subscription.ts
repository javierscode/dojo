import * as Api from "@dojo/api-schema";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { useEffect } from "react";
import { ServerEventRepository } from "@/domain/repositories/server-event.repository";
import { toggle } from "@/domain/states/settings-panel.state";
import { useRuntime } from "@/application/contexts/app/runtime.context";
import { useSetSettingsPanel } from "@/application/contexts/settings/settings-panel.context";

export function useAppEvents() {
  const runtime = useRuntime();
  const setSettingsPanel = useSetSettingsPanel();
  useEffect(
    () =>
      runtime.runSync(
        ServerEventRepository.useSync((events) =>
          events.subscribe("app", (event) => {
            if (Option.isSome(decodeSettingsToggleRequested(event))) setSettingsPanel(toggle);
          }),
        ),
      ),
    [runtime, setSettingsPanel],
  );
}

const decodeSettingsToggleRequested = Schema.decodeUnknownOption(Api.SettingsToggleRequestedDto);
