import type { Mission } from "../../../domain/entities/mission.entity";
import type { PassageSource } from "../../../domain/value-objects/message.vo";
import { Markdown } from "../shared/Markdown";
import { ViewPage } from "./ViewPage";

export type MissionViewProps = { mission: Mission };

/** The mission read like a document: why, then what success looks like and its limits. */
export function MissionView({ mission }: MissionViewProps) {
  return (
    <ViewPage
      title="Mission"
      what="your mission"
      source={mission.kind === "missing" ? null : MISSION}
      revision={JSON.stringify(mission)}
    >
      <MissionBody mission={mission} />
    </ViewPage>
  );
}

const MISSION: PassageSource = { _tag: "View", view: "mission" };

const DOC = "font-serif text-[17px] leading-[1.65]";

function MissionBody({ mission }: MissionViewProps) {
  switch (mission.kind) {
    case "valid":
      return (
        <div className={DOC}>
          <Markdown className="text-[21px] leading-snug">{mission.why}</Markdown>
          <Section title="Success looks like" items={mission.successLooksLike} />
          <Section title="Constraints" items={mission.constraints} />
          <Section title="Out of scope" items={mission.outOfScope} />
        </div>
      );
    case "raw":
      return <Markdown className={DOC}>{mission.markdown}</Markdown>;
    case "missing":
      return (
        <p className="text-sm text-muted-foreground">Your tutor hasn't written your mission yet.</p>
      );
  }
}

function Section({ title, items }: { title: string; items: ReadonlyArray<string> }) {
  return (
    <>
      <h2 className="mt-7 mb-2 font-sans text-[15px] leading-[1.3] font-semibold text-primary">
        {title}
      </h2>
      <ul className="mb-3 list-disc pl-[1.2em]">
        {items.map((item, index) => (
          <li key={index} className="my-1">
            <Markdown inline>{item}</Markdown>
          </li>
        ))}
      </ul>
    </>
  );
}
