import { summoned } from "@/domain/states/chat-column.state";
import { showChat } from "@/domain/states/layout.state";
import { close } from "@/domain/states/settings-panel.state";
import { useSetChatColumn } from "@/application/contexts/chat/chat-column.context";
import { useSetLayout } from "@/application/contexts/layout/layout.context";
import { useSetSettingsPanel } from "@/application/contexts/settings/settings-panel.context";

/**
 * Takes the learner to the composer: closes Settings, which covers the chat, shows the chat if
 * hidden, switches it to the live session if it shows a finished lesson's, and focuses the
 * composer.
 */
export function useOpenComposer(): () => void {
  const setLayout = useSetLayout();
  const setSettingsPanel = useSetSettingsPanel();
  const setChatColumn = useSetChatColumn();
  return () => {
    setSettingsPanel(close);
    setLayout(showChat);
    setChatColumn(summoned);
  };
}
