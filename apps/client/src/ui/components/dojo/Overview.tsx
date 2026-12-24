import { cn } from "@dojo/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { BookOpenIcon, TargetIcon } from "lucide-react";
import { Children, type ReactNode } from "react";
import {
  useMissionArrival,
  useSetMissionArrival,
} from "../../../application/contexts/dojo/mission-arrival.context";
import { useTranscript } from "../../../application/queries/session/use-transcript.query";
import type { Dojo } from "../../../domain/entities/dojo.entity";
import type { RawMission, ValidMission } from "../../../domain/entities/mission.entity";
import { Markdown } from "../shared/Markdown";
import { OverviewTile } from "./OverviewTile";

export type OverviewProps = {
  dojo: Dojo;
  /** Once saved, a mission the tutor later breaks still shows, as the Markdown it wrote. */
  mission: ValidMission | RawMission;
  /** One tile per file; a tile left out says what is coming. */
  lesson?: ReactNode;
  resources?: ReactNode;
  references?: ReactNode;
  learningRecords?: ReactNode;
  learningRecordCount?: number;
};

/** The page a Dojo opens on: its mission, then a tile for each of its files. */
export function Overview({
  dojo,
  mission,
  lesson,
  resources,
  references,
  learningRecords,
  learningRecordCount = 0,
}: OverviewProps) {
  const turn = useTranscript(dojo.id).data?.turn ?? dojo.turn;
  const arrived = useMissionArrival((arrival) => arrival === dojo.id);
  const setArrival = useSetMissionArrival();
  const blocks = [
    <div key="head" className="mb-6">
      <h1 className="mb-1.5 text-[28px] leading-[1.15] font-bold tracking-[-0.02em]">
        {mission.kind === "valid" ? mission.name : dojo.name}
      </h1>
      <p className="text-sm text-muted-foreground">
        {dojo.phase === "planning"
          ? "Setting up with your tutor"
          : `${learningRecordCount} learning records`}
      </p>
    </div>,
    <OverviewTile
      key="mission"
      title={
        <>
          <TargetIcon className="size-4" />
          Mission
        </>
      }
      aside={
        <Link
          to="/dojos/$dojoId/mission/"
          params={{ dojoId: dojo.id }}
          className="text-xs font-medium text-primary hover:underline"
        >
          See all
        </Link>
      }
      flash={arrived}
      onFlashEnd={() => setArrival(null)}
      className="mb-4"
    >
      {mission.kind === "valid" ? (
        <>
          <Markdown className="font-serif text-lg leading-snug">{mission.why}</Markdown>
          <ul className="mt-3 list-disc pl-5 font-serif text-[15px] text-muted-foreground">
            {mission.successLooksLike.map((item, index) => (
              <li key={index} className="my-1">
                <Markdown inline>{item}</Markdown>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <Markdown className="font-serif text-[15px] leading-normal">{mission.markdown}</Markdown>
      )}
    </OverviewTile>,
    <div key="lesson" className="mb-4">
      {lesson ?? (
        <OverviewTile
          waiting
          title={
            <>
              <BookOpenIcon className="size-4" />
              Lesson 1
            </>
          }
        >
          <p className="text-sm text-muted-foreground">
            Agreed with you in the chat, once the mission and resources are in.
          </p>
        </OverviewTile>
      )}
    </div>,
    <div key="files" className="mb-4 grid grid-cols-2 gap-4">
      {resources ?? (
        <OverviewTile
          waiting
          title="Resources"
          aside={
            turn === "tutor" ? (
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span
                  aria-hidden="true"
                  className="size-2.5 animate-spin rounded-full border-[1.5px] border-current border-r-transparent motion-reduce:animate-none"
                />
                Searching
              </span>
            ) : null
          }
        >
          {turn === "tutor" ? (
            <div aria-hidden="true" className="space-y-3 pt-1">
              {["w-[80%]", "w-[66%]", "w-[72%]"].map((width) => (
                <div
                  key={width}
                  className={cn("h-2.5 animate-pulse rounded-full bg-muted", width)}
                />
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Found after the mission.</p>
          )}
        </OverviewTile>
      )}
      {references ?? (
        <OverviewTile waiting title="References">
          <p className="text-sm text-muted-foreground">Written by your tutor as lessons go.</p>
        </OverviewTile>
      )}
    </div>,
    <div key="records">
      {learningRecords ?? (
        <OverviewTile waiting title="Learning records">
          <p className="text-sm text-muted-foreground">
            What you learn, already know or get wrong, from your first lesson on.
          </p>
        </OverviewTile>
      )}
    </div>,
  ];
  return (
    <div className="mx-auto max-w-[72ch] px-10 pt-2 pb-30">
      {Children.map(blocks, (block, index) => (
        // The Overview rises in block by block as the conversation moves aside.
        <div
          className={cn(
            arrived &&
              "animate-in fill-mode-backwards duration-280 ease-out fade-in slide-in-from-bottom-3",
          )}
          style={arrived ? { animationDelay: `${60 + index * 40}ms` } : undefined}
        >
          {block}
        </div>
      ))}
    </div>
  );
}
