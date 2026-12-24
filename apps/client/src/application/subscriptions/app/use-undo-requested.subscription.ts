import * as Api from "@dojo/api-schema";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { useEffect } from "react";
import { ServerEventRepository } from "@/domain/repositories/server-event.repository";
import { useRuntime } from "@/application/contexts/app/runtime.context";

/** Calls `onUndo` each time Edit › Undo is chosen in the app menu, while it is not null. */
export function useUndoRequested(onUndo: (() => void) | null) {
  const runtime = useRuntime();
  useEffect(() => {
    if (onUndo === null) return;
    return runtime.runSync(
      ServerEventRepository.useSync((events) =>
        events.subscribe("app", (event) => {
          if (Option.isSome(decodeUndoRequested(event))) onUndo();
        }),
      ),
    );
  }, [runtime, onUndo]);
}

const decodeUndoRequested = Schema.decodeUnknownOption(Api.UndoRequestedDto);
