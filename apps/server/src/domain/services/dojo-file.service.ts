import { basename, sep } from "node:path";
import type { DojoFile } from "@dojo/api-schema";
import { Option } from "effect";
import type { ContractResult } from "@/domain/value-objects/contract-result.vo";
import { learningRecordContract } from "./learning-record-contract.service";
import { missionContract } from "./mission-contract.service";
import { insideDojo } from "./path-policy.service";
import { referenceContract } from "./reference-contract.service";
import { resourcesContract } from "./resources-contract.service";

/** A file the tutor wrote that has a contract and a view, with its path inside the Dojo. */
export interface DojoFileTarget {
  readonly file: DojoFile;
  readonly inside: string;
}

/**
 * Which of the Dojo's files `path` is, if any. Names compare case-insensitively, since macOS
 * volumes are.
 */
export const dojoFileAt = (root: string, path: string): Option.Option<DojoFileTarget> =>
  Option.flatMap(insideDojo(root, path), (inside) => {
    const [first = "", second, ...deeper] = inside.toLowerCase().split(sep);
    const nested = second !== undefined && second.endsWith(".md") && deeper.length === 0;
    if (second === undefined && first === "mission.md")
      return Option.some({ file: "mission" as const, inside });
    if (second === undefined && first === "resources.md")
      return Option.some({ file: "resources" as const, inside });
    if (nested && first === "learning-records")
      return Option.some({ file: "learning-records" as const, inside });
    if (nested && first === "reference")
      return Option.some({ file: "references" as const, inside });
    return Option.none();
  });

/**
 * What breaks the contract of `content`, written to `target`, one line per issue as the tutor
 * reads it: `<file> line <n>: <message>`. `existing` holds the learning records' numbers.
 */
export const issuesOf = (input: {
  readonly target: DojoFileTarget;
  readonly content: string;
  readonly existing: ReadonlyArray<number>;
}): ReadonlyArray<string> => {
  const result = contractOf(input);
  return result._tag === "Valid"
    ? []
    : result.issues.map((issue) => `${input.target.inside} line ${issue.line}: ${issue.message}`);
};

function contractOf(input: {
  readonly target: DojoFileTarget;
  readonly content: string;
  readonly existing: ReadonlyArray<number>;
}): ContractResult<unknown> {
  switch (input.target.file) {
    case "mission":
      return missionContract(input.content);
    case "resources":
      return resourcesContract(input.content);
    case "learning-records":
      return learningRecordContract({
        text: input.content,
        fileName: basename(input.target.inside),
        existing: input.existing,
      });
    case "references":
      return referenceContract(input.content);
  }
}
