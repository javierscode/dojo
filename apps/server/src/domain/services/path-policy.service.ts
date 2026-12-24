import { isAbsolute, relative, resolve, sep } from "node:path";
import { Option } from "effect";

export type PathDecision = "allow" | "deny";

/** The tools that only read, which may reach anywhere inside the Dojo. */
export const readTools: ReadonlySet<string> = new Set(["Read", "Glob", "Grep"]);

/**
 * Whether a tool may touch a path: reads anywhere inside the Dojo, writes inside it except under
 * `.dojo/`. `root` must already be the folder's real path, and `path` the target's with symlinks
 * resolved, because this only resolves `.` and `..`.
 */
export const decide = (input: {
  readonly root: string;
  readonly tool: string;
  readonly path: string | undefined;
}): PathDecision => {
  if (input.path === undefined) return "allow";
  return Option.match(insideDojo(input.root, input.path), {
    onNone: () => "deny",
    onSome: (inside) => (readTools.has(input.tool) || !isAppOwned(inside) ? "allow" : "deny"),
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
