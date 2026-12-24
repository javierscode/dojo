import { type ContractResult, verdict } from "@/domain/value-objects/contract-result.vo";
import { lineOf, parseMarkdown, plainTextOf, sourceOf } from "./markdown.service";

export interface ReferenceContent {
  readonly title: string;
  readonly body: string;
}

/** Checks a reference against its contract: a title, then any Markdown. */
export const referenceContract = (text: string): ContractResult<ReferenceContent> => {
  const [first, ...body] = parseMarkdown(text).children;
  const heading = first?.type === "heading" && first.depth === 1 ? first : undefined;
  const title = heading === undefined ? "" : plainTextOf(heading).trim();
  return verdict(
    heading === undefined
      ? [{ line: 1, message: 'A reference starts with a "# " heading: its title.' }]
      : title === ""
        ? [{ line: lineOf(heading), message: 'A reference\'s "# " heading holds its title.' }]
        : [],
    () => ({ title, body: sourceOf(text, body) }),
  );
};
