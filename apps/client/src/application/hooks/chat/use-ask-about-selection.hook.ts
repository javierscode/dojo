import { ask } from "../../../domain/states/pending-passages.state";
import type { PassageSegment } from "../../../domain/value-objects/message.vo";
import { useSetPendingPassages } from "../../contexts/chat/pending-passages.context";

/**
 * Asks about a passage: the composer inserts it as a token where its cursor is. Returns the id
 * the passage stays pending under until the message goes.
 */
export function useAskAboutSelection(): (passage: PassageSegment) => string {
  const setPending = useSetPendingPassages();
  return (passage) => {
    const id = crypto.randomUUID();
    setPending(ask(id, passage));
    return id;
  };
}
