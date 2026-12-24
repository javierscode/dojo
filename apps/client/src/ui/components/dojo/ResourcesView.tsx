import { BookOpenIcon, CircleDashedIcon, UsersIcon } from "lucide-react";
import { type ComponentType, useId } from "react";
import type { Resource, Resources } from "@/domain/entities/resources.entity";
import { ExternalLink } from "@/ui/components/shared/ExternalLink";
import { Markdown } from "@/ui/components/shared/Markdown";
import { ViewPage } from "./ViewPage";

export type ResourcesViewProps = { resources: Resources };

/** The sources the tutor vetted, grouped, with the primary one labelled and what is missing. */
export function ResourcesView({ resources }: ResourcesViewProps) {
  switch (resources.kind) {
    case "valid": {
      const count = resources.toLearnFrom.length + resources.peopleToAsk.length;
      return (
        <ViewPage
          title="Resources"
          subheading={`${count} ${count === 1 ? "source" : "sources"} your tutor has vetted`}
          what="your resources"
        >
          <Group title="To learn from" icon={BookOpenIcon} resources={resources.toLearnFrom} />
          <Group
            title="People to ask"
            icon={UsersIcon}
            resources={resources.peopleToAsk}
            note={resources.peopleToAskNote}
          />
          <div role="note" className="mt-8 flex gap-3 rounded-lg bg-muted px-4 py-3 text-sm">
            <CircleDashedIcon aria-hidden="true" className="mt-0.5 size-4 flex-none text-warning" />
            <div>
              <strong className="font-semibold">Still missing.</strong>{" "}
              <Markdown className="contents font-serif text-[15px] [&>p:first-child]:inline">
                {resources.stillMissing}
              </Markdown>
            </div>
          </div>
        </ViewPage>
      );
    }
    case "raw":
      return (
        <ViewPage title="Resources" what="your resources">
          <Markdown className="font-serif text-[17px] leading-[1.65]">
            {resources.markdown}
          </Markdown>
        </ViewPage>
      );
    case "missing":
      return (
        <ViewPage title="Resources" what="your resources">
          <p className="text-sm text-muted-foreground">
            Your tutor hasn't found any resources yet.
          </p>
        </ViewPage>
      );
  }
}

type GroupProps = {
  title: string;
  icon: ComponentType<{ className?: string }>;
  resources: ReadonlyArray<Resource>;
  /** Markdown the tutor wrote around the list, such as why there is no one to ask. */
  note?: string;
};

// "People to ask" may hold no one when the learner wants no community; it shows only if the tutor
// said why.
function Group({ title, icon: Icon, resources, note = "" }: GroupProps) {
  const titleId = useId();
  if (resources.length === 0 && note === "") return null;
  return (
    <section aria-labelledby={titleId} className="mb-7">
      <h2 id={titleId} className="mb-1 text-sm font-semibold text-primary">
        {title}
      </h2>
      {note === "" ? null : (
        <Markdown className="mt-2 mb-1 font-serif text-[15px] leading-normal text-foreground/85">
          {note}
        </Markdown>
      )}
      {resources.length === 0 ? null : (
        <ul>
          {resources.map((resource, index) => (
            <li key={index} className="flex gap-3.5 border-b py-3.5 last:border-b-0">
              <div className="grid size-8 flex-none place-items-center rounded-lg bg-muted text-muted-foreground">
                <Icon className="size-4" />
              </div>
              <div className="min-w-0">
                <div>
                  <ExternalLink
                    href={resource.url}
                    className="font-semibold text-foreground hover:text-primary"
                  >
                    {resource.title}
                  </ExternalLink>
                  <span className="ml-1.5 text-xs text-muted-foreground">
                    {hostOf(resource.url)}
                  </span>
                  {resource.primary ? (
                    <span className="ml-2 text-xs font-semibold text-primary">Primary source</span>
                  ) : null}
                </div>
                <Markdown className="mt-0.5 font-serif text-[15px] leading-normal text-foreground/85">
                  {resource.note}
                </Markdown>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function hostOf(url: string): string {
  return URL.parse(url)?.hostname.replace(/^www\./, "") ?? "";
}
