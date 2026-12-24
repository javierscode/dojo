import type { Heading, Nodes, Root, RootContent } from "mdast";
import remarkFrontmatter from "remark-frontmatter";
import remarkParse from "remark-parse";
import { unified } from "unified";
import type { ContractIssue } from "@/domain/value-objects/contract-result.vo";

const parser = unified().use(remarkParse).use(remarkFrontmatter, ["yaml"]);

/** CommonMark's tree of `text`, with a leading `---` block read as YAML frontmatter. */
export const parseMarkdown = (text: string): Root => parser.parse(text);

/** The 1-based line `node` starts on. */
export const lineOf = (node: Nodes): number => node.position?.start.line ?? 1;

/** The line after the document's last node, where something missing from its end would go. */
export const lineAfter = (root: Root): number =>
  (root.children.at(-1)?.position?.end.line ?? 0) + 1;

/** The source of `nodes`, from the first one's start to the last one's end, trimmed. */
export const sourceOf = (text: string, nodes: ReadonlyArray<Nodes>): string => {
  const start = nodes[0]?.position?.start.offset;
  const end = nodes.at(-1)?.position?.end.offset;
  return start === undefined || end === undefined ? "" : text.slice(start, end).trim();
};

/** A node's text without its Markdown, as a heading's or a link's title reads. */
export const plainTextOf = (node: Nodes): string => {
  // A title like `Vec<T>` parses `<T>` as inline HTML, which is still part of what it reads.
  if (
    "value" in node &&
    (node.type === "text" || node.type === "inlineCode" || node.type === "html")
  )
    return node.value;
  if ("children" in node) return node.children.map((child) => plainTextOf(child)).join("");
  return "";
};

export interface Section {
  readonly title: string;
  readonly heading: Heading;
  readonly nodes: ReadonlyArray<RootContent>;
}

/** `nodes` split at each `##` heading: what comes before the first, then each section. */
export const sectionsOf = (
  nodes: ReadonlyArray<RootContent>,
): { readonly before: ReadonlyArray<RootContent>; readonly sections: ReadonlyArray<Section> } => {
  const before: Array<RootContent> = [];
  const sections: Array<{ title: string; heading: Heading; nodes: Array<RootContent> }> = [];
  for (const node of nodes) {
    if (node.type === "heading" && node.depth === 2)
      sections.push({ title: plainTextOf(node).trim(), heading: node, nodes: [] });
    else (sections.at(-1)?.nodes ?? before).push(node);
  }
  return { before, sections };
};

/**
 * Checks that `sections` are exactly `required`, each once and in that order. A missing section's
 * issue sits where it should start: on the next required section present, or after the end.
 * `start` says what the first required section follows.
 */
export const checkSections = (input: {
  readonly file: string;
  readonly required: ReadonlyArray<string>;
  readonly start: string;
  readonly sections: ReadonlyArray<Section>;
  readonly end: number;
}): {
  readonly issues: ReadonlyArray<ContractIssue>;
  readonly found: ReadonlyMap<string, Section>;
} => {
  const { file, required, sections } = input;
  const issues: Array<ContractIssue> = [];
  const found = new Map<string, Section>();
  for (const section of sections) {
    if (!required.includes(section.title))
      issues.push({
        line: lineOf(section.heading),
        message: `${file} has only the sections ${listed(required.map(heading))}.`,
      });
    else if (found.has(section.title))
      issues.push({
        line: lineOf(section.heading),
        message: `${file} has one ${heading(section.title)} section.`,
      });
    else found.set(section.title, section);
  }
  const present = [...found.values()];
  const rank = (section: Section) => required.indexOf(section.title);
  // A section is out of place when one that should come before it comes after it.
  const misplaced = new Set(
    present.filter((section, at) =>
      present.slice(at + 1).some((later) => rank(later) < rank(section)),
    ),
  );
  for (const section of misplaced)
    issues.push({
      line: lineOf(section.heading),
      message: `${file} needs ${heading(section.title)} after ${heading(required[rank(section) - 1] ?? "")}.`,
    });
  required.forEach((title, index) => {
    if (found.has(title)) return;
    const next = present.find((section) => !misplaced.has(section) && rank(section) > index);
    const previous = index === 0 ? input.start : heading(required[index - 1] ?? "");
    issues.push({
      line: next === undefined ? input.end : lineOf(next.heading),
      message: `${file} needs a ${heading(title)} section after ${previous}.`,
    });
  });
  return { issues, found };
};

function heading(title: string): string {
  return `"## ${title}"`;
}

function listed(items: ReadonlyArray<string>): string {
  return items.length <= 1
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}
