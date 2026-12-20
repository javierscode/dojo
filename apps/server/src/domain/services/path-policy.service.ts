import { isAbsolute, relative, resolve, sep } from "node:path";

export type PathDecision = "allow" | "deny";

const readTools = new Set(["Read", "Glob", "Grep"]);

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
  const inside = relative(input.root, resolve(input.root, input.path));
  if (escapes(inside)) return "deny";
  if (readTools.has(input.tool)) return "allow";
  return isAppOwned(inside) ? "deny" : "allow";
};

function escapes(inside: string): boolean {
  return inside === ".." || inside.startsWith(`..${sep}`) || isAbsolute(inside);
}

// macOS volumes are case-insensitive, so `.DOJO` is the same folder.
function isAppOwned(inside: string): boolean {
  return inside.split(sep)[0]?.toLowerCase() === ".dojo";
}
