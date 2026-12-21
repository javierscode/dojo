import { showChat } from "../../../domain/states/layout.state";
import { summoned } from "../../../domain/states/chat-column.state";
import { useSetChatColumn } from "../../contexts/chat/chat-column.context";
import { useSetLayout } from "../../contexts/layout/layout.context";

/**
 * Takes the learner to the composer: shows the chat if hidden, switches it to the live session if
 * it shows a finished lesson's, and focuses the composer.
 */
export function useOpenComposer(): () => void {
  const setLayout = useSetLayout();
  const setChatColumn = useSetChatColumn();
  return () => {
    setLayout(showChat);
    setChatColumn(summoned);
  };
}
