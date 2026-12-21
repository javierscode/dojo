import { InfoIcon } from "lucide-react";

export type ReadOnlyNoteProps = {
  /** What the view shows, as the note names it: "your mission", "your resources". */
  what: string;
};

/** Ends a view: the tutor keeps it up to date, and changes go through the chat. */
export function ReadOnlyNote({ what }: ReadOnlyNoteProps) {
  return (
    <p className="mt-10 flex items-center gap-2 text-xs text-muted-foreground">
      <InfoIcon aria-hidden="true" className="size-3.5 flex-none" />
      Your tutor keeps {what} up to date. To change something, select it and ask in the chat.
    </p>
  );
}
