import { cn } from "@dojo/ui/lib/utils";
import type { DojoId, Turn } from "@dojo/api-schema";
import { Link } from "@tanstack/react-router";
import { useId } from "react";
import { useDraft } from "../../../application/queries/lesson/use-draft.query";
import { useTranscript } from "../../../application/queries/session/use-transcript.query";
import type { Dojo } from "../../../domain/entities/dojo.entity";
import type { LessonSummary } from "../../../domain/entities/lesson-summary.entity";
import { DojoRowAction } from "./DojoRowAction";
import { DojoSwitcherCard } from "./DojoSwitcherCard";
import { TurnMarker } from "./TurnMarker";

/** Which of the Dojo's files exist, so their views can open; records and references are counted. */
export type DojoViews = {
  mission: boolean;
  resources: boolean;
  learningRecords: number;
  references: number;
};

export type DojoSidebarProps = {
  dojo: Dojo;
  views: DojoViews;
  lessons: ReadonlyArray<LessonSummary>;
};

/** The open Dojo, its views, dimmed until their file exists, and its lessons. */
export function DojoSidebar({ dojo, views, lessons }: DojoSidebarProps) {
  const lessonsId = useId();
  const turn = useTranscript(dojo.id).data?.turn ?? dojo.turn;
  return (
    <>
      <DojoSwitcherCard
        dojo={dojo}
        rowAction={(row) => <DojoRowAction dojo={row} current={dojo.id} />}
      />
      <div className="space-y-5 px-3 pb-3">
        <ul aria-label="This Dojo" className="space-y-0.5">
          <ViewLink to="/dojos/$dojoId/" dojoId={dojo.id} ready label="Overview" />
          <ViewLink
            to="/dojos/$dojoId/mission/"
            dojoId={dojo.id}
            ready={views.mission}
            label="Mission"
          />
          <ViewLink
            to="/dojos/$dojoId/resources/"
            dojoId={dojo.id}
            ready={views.resources}
            label="Resources"
          />
          <ViewLink
            to="/dojos/$dojoId/records/"
            dojoId={dojo.id}
            ready={views.learningRecords > 0}
            label="Learning records"
            count={views.learningRecords}
          />
          <ViewLink
            to="/dojos/$dojoId/references/"
            dojoId={dojo.id}
            ready={views.references > 0}
            label="References"
            count={views.references}
          />
        </ul>
        <div>
          <div
            id={lessonsId}
            className="flex h-7 items-center px-2 text-xs font-medium text-muted-foreground"
          >
            Lessons
          </div>
          <ul aria-labelledby={lessonsId} className="space-y-0.5">
            {lessons.length === 0 ? (
              <li className="px-2 py-1 text-[13px] text-muted-foreground">None yet</li>
            ) : (
              lessons.map((lesson) => (
                <LessonItem key={lesson.number} dojoId={dojo.id} lesson={lesson} turn={turn} />
              ))
            )}
          </ul>
        </div>
      </div>
    </>
  );
}

type LessonItemProps = { dojoId: DojoId; lesson: LessonSummary; turn: Turn };

// A lesson the tutor is writing shows its draft's title. The turn is already the tutor's while
// it writes, and a draft written but never published must not keep the marker spinning.
function LessonItem({ dojoId, lesson, turn }: LessonItemProps) {
  const { data: draft } = useDraft(dojoId, lesson.number);
  const drafting = lesson.status === "proposed" && draft != null;
  return (
    <li>
      <Link
        to="/dojos/$dojoId/lessons/$number/"
        params={{ dojoId, number: String(lesson.number) }}
        className={cn(ITEM, "hover:bg-sidebar-accent/60")}
        activeProps={{ className: "bg-sidebar-accent font-medium" }}
      >
        <span className="w-4 text-muted-foreground tabular-nums">{lesson.number}</span>
        {lesson.status === "published" ? (
          <span className="truncate">{lesson.title}</span>
        ) : (
          <>
            <span className="truncate">{drafting ? draft.title : "Being agreed"}</span>
            <span className="ml-auto flex items-center">
              <TurnMarker turn={turn} />
            </span>
          </>
        )}
      </Link>
    </li>
  );
}

type ViewLinkProps = {
  to:
    | "/dojos/$dojoId/"
    | "/dojos/$dojoId/mission/"
    | "/dojos/$dojoId/resources/"
    | "/dojos/$dojoId/records/"
    | "/dojos/$dojoId/references/";
  dojoId: DojoId;
  ready: boolean;
  label: string;
  count?: number;
};

const ITEM = "flex h-8 w-full items-center gap-2 rounded-md px-2 text-[13px]";

function ViewLink({ to, dojoId, ready, label, count }: ViewLinkProps) {
  const content =
    count === undefined || count === 0 ? (
      label
    ) : (
      <>
        <span>{label}</span>
        <span className="ml-auto text-xs text-muted-foreground tabular-nums">{count}</span>
      </>
    );
  return (
    <li>
      {ready ? (
        <Link
          to={to}
          params={{ dojoId }}
          activeOptions={{ exact: true }}
          className={cn(ITEM, "hover:bg-sidebar-accent/60")}
          activeProps={{ className: "bg-sidebar-accent font-medium" }}
        >
          {content}
        </Link>
      ) : (
        // A link with no target yet: still named and listed, but not focusable or followed.
        <a role="link" aria-disabled="true" className={cn(ITEM, "text-muted-foreground/60")}>
          {content}
        </a>
      )}
    </li>
  );
}
