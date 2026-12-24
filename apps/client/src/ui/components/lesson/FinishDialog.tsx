import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@dojo/ui/components/alert-dialog";
import { Button } from "@dojo/ui/components/button";
import { Kbd } from "@dojo/ui/components/kbd";
import { useRef } from "react";

export type FinishDialogProps = {
  open: boolean;
  onOpenChange(open: boolean): void;
  number: number;
  /** How many answer-holding blocks are blank. */
  blank: number;
  onConfirm(): void;
};

/** Asks before finishing, since finishing freezes every answer; ↵ confirms and Esc keeps studying. */
export function FinishDialog({ open, onOpenChange, number, blank, onConfirm }: FinishDialogProps) {
  const confirm = useRef<HTMLButtonElement>(null);
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent initialFocus={confirm} className="data-[size=default]:sm:max-w-[460px]">
        <AlertDialogHeader>
          <AlertDialogTitle render={<h2 />}>Finish lesson {number}?</AlertDialogTitle>
          <AlertDialogDescription>
            Your answers freeze and your tutor reviews them.{blankSentence(blank)}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>
            Keep studying
            <Kbd aria-hidden="true">esc</Kbd>
          </AlertDialogCancel>
          <Button ref={confirm} onClick={onConfirm}>
            I'm done
            <Kbd aria-hidden="true" className="bg-primary-foreground/20 text-inherit">
              ↵
            </Kbd>
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function blankSentence(blank: number): string {
  if (blank === 0) return "";
  if (blank === 1) return " 1 block is blank; it goes as unanswered.";
  return ` ${blank} blocks are blank; they go as unanswered.`;
}
