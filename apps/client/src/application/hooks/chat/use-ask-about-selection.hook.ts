import { ask } from "../../../domain/states/pending-passages.state";
import type { PassageSegment } from "../../../domain/value-objects/message.vo";
import { useSetPendingPassages } from "../../contexts/chat/pending-passages.context";
import { useOpenComposer } from "./use-open-composer.hook";

/**
 * Asks about a passage: the composer, opened if need be, inserts it as a token where its cursor
 * is. Returns the id the passage stays pending under until the message goes.
 */
export function useAskAboutSelection(): (passage: PassageSegment) => string {
  const setPending = useSetPendingPassages();
  const openComposer = useOpenComposer();
  return (passage) => {
    const id = crypto.randomUUID();
    setPending(ask(id, passage));
    openComposer();
    return id;
  };
}
