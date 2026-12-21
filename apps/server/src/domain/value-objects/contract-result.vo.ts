import { Array } from "effect";

/** What breaks a Dojo file's contract, on the 1-based line the tutor should look at. */
export interface ContractIssue {
  readonly line: number;
  readonly message: string;
}

/** A Dojo file checked against its contract: its parts, or every issue found. */
export type ContractResult<A> =
  | { readonly _tag: "Valid"; readonly value: A }
  | { readonly _tag: "Issues"; readonly issues: Array.NonEmptyReadonlyArray<ContractIssue> };

export const Valid = <A>(value: A): ContractResult<A> => ({ _tag: "Valid", value });

export const Issues = <A = never>(
  issues: Array.NonEmptyReadonlyArray<ContractIssue>,
): ContractResult<A> => ({ _tag: "Issues", issues });

/** `value` when nothing was found, else the issues in the order of their lines. */
export const verdict = <A>(
  issues: ReadonlyArray<ContractIssue>,
  value: () => A,
): ContractResult<A> => {
  const sorted = [...issues].sort((a, b) => a.line - b.line);
  return Array.isReadonlyArrayNonEmpty(sorted) ? Issues(sorted) : Valid(value());
};
