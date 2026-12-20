import type { Dojo } from "../../../domain/entities/dojo.entity";
import { DojoStatus } from "./DojoStatus";

export type InterviewProps = { dojo: Dojo };

/** The mission interview, filling the centre at reading width until the mission is saved. */
export function Interview({ dojo }: InterviewProps) {
  return (
    <div className="grid h-full grid-rows-[auto_minmax(0,1fr)_auto]">
      <div className="mx-auto flex w-full max-w-[68ch] items-center justify-between gap-3 px-6 pt-2">
        <span className="truncate text-sm text-muted-foreground">{dojo.name}</span>
        <DojoStatus phase={dojo.phase} turn={dojo.turn} />
      </div>
      <div className="overflow-auto">
        <div className="mx-auto flex max-w-[68ch] flex-col gap-5 px-6 pt-6 pb-10 leading-relaxed" />
      </div>
      <div className="mx-auto w-full max-w-[68ch] px-6 pb-5">
        <div className="rounded-xl border border-input bg-card shadow-sm">
          <textarea
            rows={1}
            aria-label="Message your tutor"
            placeholder="Answer your tutor…"
            className="block w-full resize-none border-0 bg-transparent px-3.5 pt-3 pb-3 text-sm outline-none"
          />
        </div>
      </div>
    </div>
  );
}
