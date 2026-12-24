import type { DojoId } from "@dojo/api-schema";
import { Link } from "@tanstack/react-router";
import { ChevronLeftIcon } from "lucide-react";
import type { Reference } from "@/domain/entities/reference.entity";
import { Markdown } from "@/ui/components/shared/Markdown";
import { ViewPage } from "./ViewPage";

export type ReferenceReaderProps = { dojoId: DojoId; reference: Reference };

/** One reference, as a document, with a way back to the list. */
export function ReferenceReader({ dojoId, reference }: ReferenceReaderProps) {
  const back = (
    <Link
      to="/dojos/$dojoId/references/"
      params={{ dojoId }}
      className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
    >
      <ChevronLeftIcon aria-hidden="true" className="size-4" />
      References
    </Link>
  );
  switch (reference.kind) {
    case "valid":
      return (
        <ViewPage
          back={back}
          title={reference.title}
          what="your references"
          source={{
            _tag: "View",
            view: "reference",
            slug: reference.slug,
            title: reference.title,
          }}
          revision={reference.markdown}
        >
          <Markdown className={DOCUMENT} inReference>
            {reference.markdown}
          </Markdown>
        </ViewPage>
      );
    // With no title of its own, a broken reference goes by its file's name.
    case "raw":
      return (
        <ViewPage
          back={back}
          title={reference.slug}
          what="your references"
          source={{ _tag: "View", view: "reference", slug: reference.slug, title: reference.slug }}
          revision={reference.markdown}
        >
          <Markdown className={DOCUMENT} inReference>
            {reference.markdown}
          </Markdown>
        </ViewPage>
      );
    case "missing":
      return (
        <ViewPage back={back} what="your references">
          <p className="text-sm text-muted-foreground">This reference doesn't exist yet.</p>
        </ViewPage>
      );
  }
}

const DOCUMENT = "font-serif text-[17px] leading-[1.65]";
