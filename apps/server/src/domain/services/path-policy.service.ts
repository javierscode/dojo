import { isAbsolute, relative, resolve, sep } from "node:path";
import { Option } from "effect";

export type PathDecision = "allow" | "deny" | "deny-written-record";

/** The tools that only read, which may reach anywhere inside the Dojo. */
export const readTools: ReadonlySet<string> = new Set(["Read", "Glob", "Grep"]);

/**
 * Whether a tool may touch a path: reads anywhere inside the Dojo, writes inside it except under
 * `.dojo/` and to a learning record that `exists` already. `root` must already be the folder's real
 * path, and `path` the target's with symlinks resolved, because this only resolves `.` and `..`.
 */
export const decide = (input: {
  readonly root: string;
  readonly tool: string;
  readonly path: string | undefined;
  readonly exists: boolean;
}): PathDecision => {
  if (input.path === undefined) return "allow";
  return Option.match(insideDojo(input.root, input.path), {
    onNone: () => "deny",
    onSome: (inside) => {
      if (readTools.has(input.tool)) return "allow";
      if (isAppOwned(inside)) return "deny";
      return input.exists && isLearningRecord(inside) ? "deny-written-record" : "allow";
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

function isLearningRecord(inside: string): boolean {
  const [folder, file, ...deeper] = inside.toLowerCase().split(sep);
  return folder === "learning-records" && file?.endsWith(".md") === true && deeper.length === 0;
}
