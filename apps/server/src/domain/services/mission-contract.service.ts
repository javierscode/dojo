import type { RootContent } from "mdast";
import {
  type ContractIssue,
  type ContractResult,
  verdict,
} from "@/domain/value-objects/contract-result.vo";
import {
  checkSections,
  lineAfter,
  lineOf,
  parseMarkdown,
  plainTextOf,
  type Section,
  sectionsOf,
  sourceOf,
} from "./markdown.service";

/** A valid `MISSION.md`: its heading is the Dojo's name, and each section's items are Markdown. */
export interface MissionContent {
  readonly name: string;
  readonly why: string;
  readonly successLooksLike: ReadonlyArray<string>;
  readonly constraints: ReadonlyArray<string>;
  readonly outOfScope: ReadonlyArray<string>;
}

const SUCCESS = "Success looks like";
const CONSTRAINTS = "Constraints";
const OUT_OF_SCOPE = "Out of scope";

/** Checks `MISSION.md` against its contract. */
export const missionContract = (text: string): ContractResult<MissionContent> => {
  const root = parseMarkdown(text);
  const issues: Array<ContractIssue> = [];
  const [first, ...rest] = root.children;
  const title = first?.type === "heading" && first.depth === 1 ? first : undefined;
  const name = title === undefined ? "" : plainTextOf(title).trim();
  if (title === undefined)
    issues.push({ line: 1, message: 'MISSION.md starts with a "# " heading: the Dojo\'s name.' });
  else if (name === "")
    issues.push({
      line: lineOf(title),
      message: "MISSION.md's \"# \" heading holds the Dojo's name.",
    });
  const body = title === undefined ? root.children : rest;
  for (const node of body)
    if (node.type === "heading" && node.depth === 1)
      issues.push({ line: lineOf(node), message: 'MISSION.md has one "# " heading, at the top.' });

  const { before, sections } = sectionsOf(body);
  const why = sourceOf(text, before);
  if (why === "")
    issues.push({
      line: title === undefined ? 1 : lineOf(title),
      message: 'MISSION.md says why the learner wants this under its "# " heading.',
    });
  const checked = checkSections({
    file: "MISSION.md",
    required: [SUCCESS, CONSTRAINTS, OUT_OF_SCOPE],
    start: "why the learner wants this",
    sections,
    end: lineAfter(root),
  });
  issues.push(...checked.issues);
  const items = (name: string) => {
    const section = checked.found.get(name);
    if (section === undefined) return [];
    const found = itemsOf(text, section);
    if (found === undefined)
      issues.push({
        line: lineOf(section.heading),
        message: `MISSION.md lists its "## ${name}" as "- " items, and nothing else.`,
      });
    return found ?? [];
  };
  const successLooksLike = items(SUCCESS);
  const constraints = items(CONSTRAINTS);
  const outOfScope = items(OUT_OF_SCOPE);
  return verdict(issues, () => ({
    name,
    why,
    successLooksLike,
    constraints,
    outOfScope,
  }));
};

// Undefined unless the section holds lists alone, with at least one item and none empty.
function itemsOf(text: string, section: Section): ReadonlyArray<string> | undefined {
  if (!section.nodes.every((node: RootContent) => node.type === "list")) return undefined;
  const items = section.nodes.flatMap((node) =>
    node.type === "list" ? node.children.map((item) => sourceOf(text, item.children)) : [],
  );
  return items.length === 0 || items.includes("") ? undefined : items;
}
