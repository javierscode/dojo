import { isAbsolute, relative, resolve, sep } from "node:path";
import { Option } from "effect";

export type ToolStatus = "running" | "done" | "failed";

/**
 * A tool's activity in plain words, never a file name or a path; `None` for what the learner never
 * sees. A failed tool keeps its running label.
 */
export const label = (input: {
  readonly root: string;
  readonly tool: string;
  readonly input: unknown;
  readonly status: ToolStatus;
}): Option.Option<string> => {
  const fields = isRecord(input.input) ? input.input : {};
  switch (input.tool) {
    case "WebSearch":
      return Option.some(
        Option.match(stringField(fields, "query"), {
          onNone: () => "Searched the web",
          onSome: (query) => `Searched the web for ${query}`,
        }),
      );
    case "WebFetch":
      return Option.some(
        Option.match(Option.flatMap(stringField(fields, "url"), hostOf), {
          onNone: () => "Reading a page",
          onSome: (host) => `Reading ${host}`,
        }),
      );
  }
  const verb = readTools.has(input.tool) ? "read" : writeTools.has(input.tool) ? "write" : null;
  if (verb === null) return Option.none();
  const path = Option.firstSomeOf([
    stringField(fields, "file_path"),
    stringField(fields, "notebook_path"),
    stringField(fields, "path"),
  ]);
  return Option.flatMap(targetOf(input.root, path), (target) => {
    const labels = labelsOf(target);
    if (verb === "read") return Option.fromUndefinedOr(labels.read);
    return Option.fromUndefinedOr(input.status === "done" ? labels.done : labels.running);
  });
};

const readTools = new Set(["Read", "Glob", "Grep"]);
const writeTools = new Set(["Write", "Edit", "MultiEdit", "NotebookEdit"]);

type Target =
  | { readonly _tag: "Mission" | "Resources" | "Notes" | "Records" | "References" | "Progress" }
  | { readonly _tag: "Lesson"; readonly number: number }
  | { readonly _tag: "Other" };

type Labels = { readonly read?: string; readonly running?: string; readonly done?: string };

function labelsOf(target: Target): Labels {
  switch (target._tag) {
    case "Mission":
      return {
        read: "Reading your mission",
        running: "Saving your mission",
        done: "Mission saved",
      };
    case "Resources":
      return {
        read: "Reading your resources",
        running: "Saving your resources",
        done: "Resources saved",
      };
    case "Records":
      return {
        read: "Reading your learning records",
        running: "Writing a learning record",
        done: "Learning record saved",
      };
    case "References":
      return {
        read: "Reading your references",
        running: "Writing a reference",
        done: "Reference saved",
      };
    case "Lesson":
      return {
        read: `Reading lesson ${target.number}`,
        running: `Writing lesson ${target.number}`,
        done: `Lesson ${target.number} written`,
      };
    // The hook denies writes under .dojo/, so only reads get a line.
    case "Progress":
      return { read: "Reading your progress" };
    case "Notes":
      return {};
    case "Other":
      return { read: "Looking through your Dojo", running: "Saving a file", done: "File saved" };
  }
}

// Outside the Dojo is `None`: the hook denies it, and its path is the learner's own business.
// Names compare case-insensitively, since macOS volumes are.
function targetOf(root: string, path: Option.Option<string>): Option.Option<Target> {
  if (Option.isNone(path)) return Option.some({ _tag: "Other" });
  const inside = relative(root, resolve(root, path.value));
  if (inside === ".." || inside.startsWith(`..${sep}`) || isAbsolute(inside)) return Option.none();
  const [first = "", second] = inside.toLowerCase().split(sep);
  switch (first) {
    case "mission.md":
      return Option.some({ _tag: "Mission" });
    case "resources.md":
      return Option.some({ _tag: "Resources" });
    case "notes.md":
      return Option.some({ _tag: "Notes" });
    case "learning-records":
      return Option.some({ _tag: "Records" });
    case "reference":
      return Option.some({ _tag: "References" });
    case ".dojo":
      return Option.some({ _tag: "Progress" });
    case "lessons": {
      const number = /^(\d+)-/.exec(second ?? "")?.[1];
      return Option.some(
        number === undefined ? { _tag: "Other" } : { _tag: "Lesson", number: Number(number) },
      );
    }
    default:
      return Option.some({ _tag: "Other" });
  }
}

function hostOf(url: string): Option.Option<string> {
  return URL.canParse(url) ? Option.some(new URL(url).hostname) : Option.none();
}

function stringField(fields: Record<string, unknown>, name: string): Option.Option<string> {
  const value = fields[name];
  return typeof value === "string" && value.length > 0 ? Option.some(value) : Option.none();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
