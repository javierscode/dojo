import type { DojoId } from "@dojo/api-schema";
import { Link } from "@tanstack/react-router";
import { ChevronRightIcon, FileTextIcon } from "lucide-react";
import type { ReferenceSummary } from "../../../domain/entities/reference.entity";
import { ViewPage } from "./ViewPage";

export type ReferencesViewProps = { dojoId: DojoId; references: ReadonlyArray<ReferenceSummary> };

/** The Dojo's references, each opening in the reader. */
export function ReferencesView({ dojoId, references }: ReferencesViewProps) {
  return (
    <ViewPage
      title="References"
      subheading="Short documents to come back to. Lessons stick to them."
      what="your references"
    >
      {references.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Your tutor hasn't written any references yet.
        </p>
      ) : (
        <ul className="grid gap-3">
          {references.map((reference) => (
            <li key={reference.slug}>
              <Link
                to="/dojos/$dojoId/references/$slug/"
                params={{ dojoId, slug: reference.slug }}
                className="flex items-center gap-4 rounded-lg bg-[color-mix(in_srgb,var(--primary)_5%,var(--background))] p-4 hover:bg-[color-mix(in_srgb,var(--primary)_10%,var(--background))]"
              >
                <span
                  aria-hidden="true"
                  className="grid size-10 flex-none place-items-center rounded-lg bg-background text-primary"
                >
                  <FileTextIcon className="size-4.5" />
                </span>
                <span className="min-w-0 flex-1 truncate font-semibold">
                  {reference.title ?? reference.slug}
                </span>
                <ChevronRightIcon aria-hidden="true" className="size-4 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </ViewPage>
  );
}
