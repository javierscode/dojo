import { WebUrl } from "@dojo/api-schema";
import { Schema } from "effect";
import type { ListItem } from "mdast";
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

/** One resource: its link, whether it is the primary one, and why it is listed, as Markdown. */
export interface ResourceEntry {
  readonly title: string;
  readonly url: string;
  readonly primary: boolean;
  readonly note: string;
}

/** `peopleToAskNote` is what "People to ask" says outside its list, as Markdown; empty if nothing. */
export interface ResourcesContent {
  readonly toLearnFrom: ReadonlyArray<ResourceEntry>;
  readonly peopleToAsk: ReadonlyArray<ResourceEntry>;
  readonly peopleToAskNote: string;
  readonly stillMissing: string;
}

const TO_LEARN_FROM = "To learn from";
const PEOPLE_TO_ASK = "People to ask";
const STILL_MISSING = "Still missing";

/** Checks `RESOURCES.md` against its contract. */
export const resourcesContract = (text: string): ContractResult<ResourcesContent> => {
  const root = parseMarkdown(text);
  const issues: Array<ContractIssue> = [];
  const [first, ...rest] = root.children;
  const titled = first?.type === "heading" && first.depth === 1;
  if (!titled)
    issues.push({
      line: 1,
      message: 'RESOURCES.md starts with a "# " heading, such as "# Resources".',
    });
  const { sections } = sectionsOf(titled ? rest : root.children);
  const checked = checkSections({
    file: "RESOURCES.md",
    required: [TO_LEARN_FROM, PEOPLE_TO_ASK, STILL_MISSING],
    start: 'its "# " heading',
    sections,
    end: lineAfter(root),
  });
  issues.push(...checked.issues);

  // "People to ask" may instead say why there is no one, as when the learner wants no community.
  const resources = (name: string, required: boolean) => {
    const section = checked.found.get(name);
    if (section === undefined) return [];
    const items = required
      ? listItemsOf(section)
      : section.nodes.flatMap((node) => (node.type === "list" ? node.children : []));
    if (items === undefined) {
      issues.push({
        line: lineOf(section.heading),
        message: `RESOURCES.md lists its "## ${name}" as "- " items, and nothing else.`,
      });
      return [];
    }
    return items.flatMap((item) => {
      const entry = entryOf(text, item);
      if (entry === undefined)
        issues.push({
          line: lineOf(item),
          message: 'Each resource starts with its link: "- [Title](https://…): why it is here."',
        });
      else if (entry.title === "")
        issues.push({
          line: lineOf(item),
          message: 'Each resource\'s link holds its title: "- [Title](https://…)".',
        });
      else if (!isWebUrl(entry.url))
        issues.push({
          line: lineOf(item),
          message: "Each resource links to a web page (http or https).",
        });
      return entry === undefined ? [] : [{ item, entry }];
    });
  };
  const toLearnFrom = resources(TO_LEARN_FROM, true);
  const peopleToAsk = resources(PEOPLE_TO_ASK, false);
  const peopleToAskNote = noteOf(text, checked.found.get(PEOPLE_TO_ASK));
  const learnFromSection = checked.found.get(TO_LEARN_FROM);
  if (learnFromSection !== undefined)
    issues.push(...primaryIssues(learnFromSection, [...toLearnFrom, ...peopleToAsk]));

  const missingSection = checked.found.get(STILL_MISSING);
  const stillMissing = missingSection === undefined ? "" : sourceOf(text, missingSection.nodes);
  if (missingSection !== undefined && stillMissing === "")
    issues.push({
      line: lineOf(missingSection.heading),
      message: `RESOURCES.md says under "## ${STILL_MISSING}" what is still missing, or that nothing is.`,
    });

  return verdict(issues, () => ({
    toLearnFrom: toLearnFrom.map(({ entry }) => entry),
    peopleToAsk: peopleToAsk.map(({ entry }) => entry),
    peopleToAskNote,
    stillMissing,
  }));
};

const isWebUrl = Schema.is(WebUrl);

// Each block outside the section's lists, in order, as the tutor wrote it.
function noteOf(text: string, section: Section | undefined): string {
  if (section === undefined) return "";
  return section.nodes
    .filter((node) => node.type !== "list")
    .map((node) => sourceOf(text, [node]))
    .filter((block) => block !== "")
    .join("\n\n");
}

// With none marked the issue sits on "## To learn from"; past the first, on each extra one.
function primaryIssues(
  learnFrom: Section,
  listed: ReadonlyArray<{ readonly item: ListItem; readonly entry: ResourceEntry }>,
): ReadonlyArray<ContractIssue> {
  const primaries = listed.filter(({ entry }) => entry.primary);
  const message = "Exactly one resource is marked (primary).";
  if (primaries.length === 0) return [{ line: lineOf(learnFrom.heading), message }];
  return primaries.slice(1).map(({ item }) => ({ line: lineOf(item), message }));
}

// Undefined unless the section holds lists alone, with at least one item.
function listItemsOf(section: Section): ReadonlyArray<ListItem> | undefined {
  if (!section.nodes.every((node) => node.type === "list")) return undefined;
  const items = section.nodes.flatMap((node) => (node.type === "list" ? node.children : []));
  return items.length === 0 ? undefined : items;
}

// `[Title](url) (primary): note`, where "(primary)" and the note are optional.
function entryOf(text: string, item: ListItem): ResourceEntry | undefined {
  const [paragraph, ...more] = item.children;
  if (paragraph?.type !== "paragraph") return undefined;
  const [link] = paragraph.children;
  const linkEnd = link?.position?.end.offset;
  if (link?.type !== "link" || linkEnd === undefined) return undefined;
  const itemEnd = (more.at(-1) ?? paragraph).position?.end.offset;
  const after = text.slice(linkEnd, itemEnd).trim();
  const primary = /^\(primary\)/i.test(after);
  const note = after
    .replace(/^\(primary\)/i, "")
    .trim()
    .replace(/^:/, "")
    .trim();
  return { title: plainTextOf(link).trim(), url: link.url, primary, note };
}
