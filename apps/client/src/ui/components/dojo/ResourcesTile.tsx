import { Link } from "@tanstack/react-router";
import { LinkIcon } from "lucide-react";
import type { DojoId } from "@dojo/api-schema";
import type { Resources } from "../../../domain/entities/resources.entity";
import { OverviewTile } from "./OverviewTile";

export type ResourcesTileProps = {
  dojoId: DojoId;
  /** Resources the tutor has written, valid or not. */
  resources: Exclude<Resources, { kind: "missing" }>;
};

/** The Overview's Resources tile: the first sources, and "See all". */
export function ResourcesTile({ dojoId, resources }: ResourcesTileProps) {
  return (
    <OverviewTile
      title="Resources"
      aside={
        <Link
          to="/dojos/$dojoId/resources/"
          params={{ dojoId }}
          className="text-xs font-medium text-primary hover:underline"
        >
          See all
        </Link>
      }
    >
      {resources.kind === "valid" ? (
        <ul>
          {[...resources.toLearnFrom, ...resources.peopleToAsk]
            .slice(0, SHOWN)
            .map((resource, index) => (
              <li key={index} className="flex items-center gap-2 py-1.5 text-sm">
                <LinkIcon aria-hidden="true" className="size-4 flex-none text-muted-foreground" />
                <span className="truncate">{resource.title}</span>
              </li>
            ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Open See all to read them.</p>
      )}
    </OverviewTile>
  );
}

const SHOWN = 3;
