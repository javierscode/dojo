import type { Turn } from "@dojo/api-schema";
import { Button } from "@dojo/ui/components/button";
import { ArrowLeftIcon } from "lucide-react";

export type ClosedConversationBarProps = {
  /** The lesson whose session is live, agreed or not. */
  liveNumber: number;
  /** The live session's turn. */
  turn: Turn;
  onBack: () => void;
};

/** In place of the composer under a closed session: where the conversation goes on, and the way back. */
export function ClosedConversationBar({ liveNumber, turn, onBack }: ClosedConversationBarProps) {
  return (
    <div
      data-slot="closed-conversation-bar"
      className="flex items-center gap-3 rounded-[calc(var(--radius)+4px)] bg-muted/70 p-3"
    >
      <p className="min-w-0 flex-1 text-[13px] text-muted-foreground">
        This conversation is closed. Lesson {liveNumber}'s chat is live,{" "}
        <span className="font-medium text-primary">
          {turn === "learner" ? "your turn" : "tutor is working"}
        </span>
        .
      </p>
      <Button variant="outline" size="sm" onClick={onBack}>
        <ArrowLeftIcon aria-hidden="true" />
        Back to live chat
      </Button>
    </div>
  );
}
