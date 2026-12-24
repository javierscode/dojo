import { isAbsolute, relative, resolve, sep } from "node:path";
import { ReferenceSlug } from "@dojo/api-schema";
import { Option, Schema } from "effect";
import { learningRecordNumberOf } from "./learning-record-contract.service";

export type PathDecision =
  | "allow"
  | "deny"
  | "deny-written-record"
  | "deny-record-name"
  | "deny-record-number"
  | "deny-reference-name";

/** The tools that only read, which may reach anywhere inside the Dojo. */
export const readTools: ReadonlySet<string> = new Set(["Read", "Glob", "Grep"]);

/**
 * Whether a tool may touch a path: reads anywhere inside the Dojo, writes inside it except under
 * `.dojo/`, to a learning record already `writtenValid`, and to a new learning record or reference
 * whose name the app could never show. `writtenValid` says a file is already at `path` and meets
 * its contract; `siblings` names the files already in the target's folder. `root` must already be
 * the folder's real path, and `path` the target's with symlinks resolved, because this only
 * resolves `.` and `..`.
 */
export const decide = (input: {
  readonly root: string;
  readonly tool: string;
  readonly path: string | undefined;
  readonly writtenValid: boolean;
  readonly siblings: ReadonlyArray<string>;
}): PathDecision => {
  if (input.path === undefined) return "allow";
  return Option.match(insideDojo(input.root, input.path), {
    onNone: () => "deny",
    onSome: (inside) => {
      if (readTools.has(input.tool)) return "allow";
      if (isAppOwned(inside)) return "deny";
      const [folder = "", name, ...deeper] = inside.split(sep);
      if (name === undefined || deeper.length > 0) return "allow";
      const isNew = !input.siblings.some((sibling) => sameName(sibling, name));
      switch (folder.toLowerCase()) {
        case "learning-records":
          if (!name.toLowerCase().endsWith(".md")) return "allow";
          if (input.writtenValid) return "deny-written-record";
          return isNew ? newRecordDecision(name, input.siblings) : "allow";
        case "reference":
          return isNew && name.toLowerCase().endsWith(".md") && !isReferenceName(name)
            ? "deny-reference-name"
            : "allow";
        default:
          return "allow";
      }
    },
  });
};

/** `path` relative to the Dojo's `root`, or `None` when it falls outside; resolves only `.` and `..`. */
export const insideDojo = (root: string, path: string): Option.Option<string> => {
  const inside = relative(root, resolve(root, path));
  return inside === ".." || inside.startsWith(`..${sep}`) || isAbsolute(inside)
    ? Option.none()
    : Option.some(inside);
};

// macOS volumes are case-insensitive, so `.DOJO` is the same folder.
function isAppOwned(inside: string): boolean {
  return inside.split(sep)[0]?.toLowerCase() === ".dojo";
}

function sameName(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

const isSlug = Schema.is(ReferenceSlug);

// The views list only references named by a slug, so any other name would never show.
function isReferenceName(name: string): boolean {
  return name.endsWith(".md") && isSlug(name.slice(0, -".md".length));
}

// A record's number is its place in the list and what `supersedes` names, so two files must never
// share one.
function newRecordDecision(name: string, siblings: ReadonlyArray<string>): PathDecision {
  const number = learningRecordNumberOf(name);
  if (number === undefined) return "deny-record-name";
  return siblings.some((sibling) => numberPrefixOf(sibling) === number)
    ? "deny-record-number"
    : "allow";
}

function numberPrefixOf(name: string): number | undefined {
  const digits = /^(\d{4})-/.exec(name)?.[1];
  return digits === undefined ? undefined : Number(digits);
}
