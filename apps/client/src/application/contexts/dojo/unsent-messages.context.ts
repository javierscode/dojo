import type { DojoId } from "@dojo/api-schema";
import { createContextSelector, createSelectiveContext } from "react-selective-context";
import type { Message } from "../../../domain/value-objects/message.vo";

/**
 * Each Dojo's message written in the composer and not sent yet. It outlives the chat, which remounts
 * as the interview moves to the chat column, and the Dojo's pages, which the launcher replaces.
 * Written in place, so typing re-renders nothing.
 */
export type UnsentMessages = Map<DojoId, Message>;

export const UnsentMessagesContext = createSelectiveContext<UnsentMessages>();

export const useUnsentMessages = createContextSelector(UnsentMessagesContext);
