import { cn } from "@dojo/ui/lib/utils";
import type { DojoId } from "@dojo/api-schema";
import { Link } from "@tanstack/react-router";
import { useId } from "react";
import type { Dojo } from "../../../domain/entities/dojo.entity";
import { DojoSwitcherCard } from "./DojoSwitcherCard";

/** Which of the Dojo's files exist, so their views can open. */
export type DojoViews = {
  mission: boolean;
  resources: boolean;
  learningRecords: boolean;
  references: boolean;
};

export type DojoSidebarProps = { dojo: Dojo; views: DojoViews };

/** The open Dojo, its views, dimmed until their file exists, and its lessons. */
export function DojoSidebar({ dojo, views }: DojoSidebarProps) {
  const lessonsId = useId();
  return (
    <>
      <DojoSwitcherCard dojo={dojo} />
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
            ready={views.learningRecords}
            label="Learning records"
          />
          <ViewLink
            to="/dojos/$dojoId/references/"
            dojoId={dojo.id}
            ready={views.references}
            label="References"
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
            <li className="px-2 py-1 text-[13px] text-muted-foreground">None yet</li>
          </ul>
        </div>
      </div>
    </>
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
};

const ITEM = "flex h-8 w-full items-center gap-2 rounded-md px-2 text-[13px]";

function ViewLink({ to, dojoId, ready, label }: ViewLinkProps) {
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
          {label}
        </Link>
      ) : (
        // A link with no target yet: still named and listed, but not focusable or followed.
        <a role="link" aria-disabled="true" className={cn(ITEM, "text-muted-foreground/60")}>
          {label}
        </a>
      )}
    </li>
  );
}
