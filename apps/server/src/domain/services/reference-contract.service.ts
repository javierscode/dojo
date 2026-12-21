import { type ContractResult, verdict } from "../value-objects/contract-result.vo";
import { parseMarkdown, plainTextOf, sourceOf } from "./markdown.service";

export interface ReferenceContent {
  readonly title: string;
  readonly body: string;
}

/** Checks a reference against its contract: a title, then any Markdown. */
export const referenceContract = (text: string): ContractResult<ReferenceContent> => {
  const [first, ...body] = parseMarkdown(text).children;
  const title = first?.type === "heading" && first.depth === 1 ? first : undefined;
  return verdict(
    title === undefined
      ? [{ line: 1, message: 'A reference starts with a "# " heading: its title.' }]
      : [],
    () => ({
      title: title === undefined ? "" : plainTextOf(title).trim(),
      body: sourceOf(text, body),
    }),
  );
};
