import { TurnMarker } from "../dojo/TurnMarker";

export type BlockFooterProps = {
  /** Where the block's review stands; only waiting so far. */
  status: "waiting";
};

/** A strip across the bottom of an answer-holding block, saying where its review stands. */
export function BlockFooter({ status }: BlockFooterProps) {
  return (
    <div
      data-slot="block-footer"
      data-status={status}
      className="-mx-[22px] mt-[18px] -mb-5 flex items-center gap-2.5 rounded-b-(--radius) bg-[color-mix(in_oklch,var(--foreground)_4%,transparent)] px-[22px] pt-3 pb-3.5 text-sm leading-normal text-muted-foreground"
    >
      <TurnMarker turn="tutor" />
      <span>Waiting for your tutor's feedback</span>
    </div>
  );
}
