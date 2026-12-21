import { Kbd } from "@dojo/ui/components/kbd";

/** What an empty chat suggests: asking about what the learner reads. */
export function EmptyChatHint() {
  return (
    <p
      data-slot="empty-chat-hint"
      className="mt-2 flex items-center justify-center gap-2 text-center text-[12.5px] text-muted-foreground"
    >
      Select text in the lesson, then press <Kbd>⌘L</Kbd>
    </p>
  );
}
