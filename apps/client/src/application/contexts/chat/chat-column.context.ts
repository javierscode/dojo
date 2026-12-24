import {
  createContextSelector,
  createContextSetter,
  createSelectiveContext,
} from "react-selective-context";
import type { ChatColumnState } from "../../../domain/states/chat-column.state";

export const ChatColumnContext = createSelectiveContext<ChatColumnState>();

export const useChatColumn = createContextSelector(ChatColumnContext);

export const useSetChatColumn = createContextSetter(ChatColumnContext);
