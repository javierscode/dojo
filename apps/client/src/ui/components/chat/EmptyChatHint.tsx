import { Kbd } from "@dojo/ui/components/kbd";

/** What a chat the learner hasn't written in suggests: asking about what they read. */
export function EmptyChatHint() {
  return (
    <p
      data-slot="empty-chat-hint"
      className="mt-2 flex items-center justify-center gap-2 text-center text-[12.5px] text-muted-foreground"
    >
      Select text in a lesson, the Mission or a reference, then press <Kbd>⌘L</Kbd>
    </p>
  );
}
