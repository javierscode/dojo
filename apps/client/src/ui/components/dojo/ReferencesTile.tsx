import type { DojoId } from "@dojo/api-schema";
import { Link } from "@tanstack/react-router";
import { FileTextIcon } from "lucide-react";
import type { ReferenceSummary } from "../../../domain/entities/reference.entity";
import { OverviewTile } from "./OverviewTile";

export type ReferencesTileProps = { dojoId: DojoId; references: ReadonlyArray<ReferenceSummary> };

/** The Overview's References tile: each reference, opening in the reader, and "See all". */
export function ReferencesTile({ dojoId, references }: ReferencesTileProps) {
  return (
    <OverviewTile
      title="References"
      aside={
        <Link
          to="/dojos/$dojoId/references/"
          params={{ dojoId }}
          className="text-xs font-medium text-primary hover:underline"
        >
          See all
        </Link>
      }
    >
      <ul>
        {references.map((reference) => (
          <li key={reference.slug}>
            <Link
              to="/dojos/$dojoId/references/$slug/"
              params={{ dojoId, slug: reference.slug }}
              className="flex items-center gap-2 py-1.5 text-sm hover:text-primary"
            >
              <FileTextIcon aria-hidden="true" className="size-4 flex-none text-muted-foreground" />
              <span className="truncate">{reference.title ?? reference.slug}</span>
            </Link>
          </li>
        ))}
      </ul>
    </OverviewTile>
  );
}
