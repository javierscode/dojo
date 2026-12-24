import { useState } from "react";
import {
  useSetSettingsPanel,
  useSettingsPanel,
} from "../../../application/contexts/settings/settings-panel.context";
import { useSetModelAndEffort } from "../../../application/mutations/dojo/use-set-model-and-effort.mutation";
import { useDeleteQueuedMessage } from "../../../application/mutations/session/use-delete-queued-message.mutation";
import { useRetryTurn } from "../../../application/mutations/session/use-retry-turn.mutation";
import { useSendMessage } from "../../../application/mutations/session/use-send-message.mutation";
import { useStopTurn } from "../../../application/mutations/session/use-stop-turn.mutation";
import { useConnection } from "../../../application/queries/connection/use-connection.query";
import { useModels } from "../../../application/queries/connection/use-models.query";
import { useTranscript } from "../../../application/queries/session/use-transcript.query";
import type { Dojo } from "../../../domain/entities/dojo.entity";
import { open } from "../../../domain/states/settings-panel.state";
import { ChatThread } from "../chat/ChatThread";
import { Composer } from "../chat/Composer";
import { ModelChip } from "../chat/ModelChip";
import { DojoStatus } from "./DojoStatus";

export type InterviewProps = { dojo: Dojo };

/** The mission interview, filling the centre at reading width until the mission is saved. */
export function Interview({ dojo }: InterviewProps) {
  const { data: transcript } = useTranscript(dojo.id);
  const sendMessage = useSendMessage();
  const { data: models = [] } = useModels();
  const setModelAndEffort = useSetModelAndEffort();
  const deleteQueued = useDeleteQueuedMessage();
  const stopTurn = useStopTurn();
  const retryTurn = useRetryTurn();
  // The list can be refetched behind a pushed TurnChanged; the transcript holds the newer turn.
  const turn = transcript?.turn ?? dojo.turn;
  const inUse = useConnection().data?.inUse ?? null;
  const reconnect = useReconnect();
  const authFailureAt = transcript?.authFailureAt ?? null;
  const blocked = authFailureAt !== null && authFailureAt !== reconnect.reconnectedAt;
  return (
    <div className="grid h-full grid-rows-[auto_minmax(0,1fr)_auto]">
      <div className="mx-auto flex w-full max-w-[68ch] items-center justify-between gap-3 px-6 pt-2">
        <span className="truncate text-sm text-muted-foreground">{dojo.name}</span>
        <DojoStatus phase={dojo.phase} turn={turn} />
      </div>
      <div className="overflow-auto">
        <div className="mx-auto max-w-[68ch] px-6 pt-6 pb-10">
          {transcript === undefined ? null : (
            <ChatThread
              transcript={transcript}
              onDeleteQueued={(id) => deleteQueued.mutate({ dojoId: dojo.id, id })}
              onRetry={() => retryTurn.mutate(dojo.id)}
              inUse={inUse}
              reconnectedAt={reconnect.reconnectedAt}
              onReconnect={() => reconnect.start(authFailureAt)}
            />
          )}
        </div>
      </div>
      <div className="mx-auto w-full max-w-[68ch] px-6 pb-5">
        <Composer
          label="Message your tutor"
          placeholder={blocked ? "Reconnect to keep talking" : "Answer your tutor…"}
          canSend={!sendMessage.isPending}
          working={turn === "tutor"}
          disabled={blocked}
          onSend={(message) => sendMessage.mutate({ dojoId: dojo.id, message })}
          onStop={() => stopTurn.mutate(dojo.id)}
          chip={
            <ModelChip
              models={models}
              model={dojo.model}
              effort={dojo.effort}
              working={turn === "tutor"}
              onChange={(choice) => setModelAndEffort.mutate({ dojoId: dojo.id, ...choice })}
            />
          }
        />
      </div>
    </div>
  );
}

// Only a passing check takes the panel out of reconnect, so once it closes, the failure the
// learner reconnected from no longer blocks them.
function useReconnect() {
  const setPanel = useSetSettingsPanel();
  const reconnecting = useSettingsPanel(
    (panel) => panel.status === "open" && panel.mode === "reconnect",
  );
  const [from, setFrom] = useState<number | null>(null);
  return {
    reconnectedAt: reconnecting ? null : from,
    start: (failureAt: number | null) => {
      setFrom(failureAt);
      setPanel(open("reconnect"));
    },
  };
}
