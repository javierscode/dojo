import { sep } from "node:path";
import type { ActivityStatus } from "@dojo/api-schema";
import { Option } from "effect";
import { insideDojo, readTools } from "./path-policy.service";

/**
 * A tool's activity in plain words, never a file name or a path; `None` for what the learner never
 * sees. A failed tool keeps its running label.
 */
export const label = (input: {
  readonly root: string;
  readonly tool: string;
  readonly input: unknown;
  readonly status: ActivityStatus;
  /** The tool's answer, once it has one. */
  readonly result?: string;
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
    case PUBLISH_LESSON:
      return Option.some(
        input.status === "done"
          ? Option.getOrElse(publishedOf(input.result), () => "Lesson published")
          : "Publishing the lesson",
      );
    case GIVE_FEEDBACK:
      return Option.some(input.status === "done" ? "Feedback saved" : "Reviewing your answers");
    case PROPOSE_LESSON:
      return Option.some(
        input.status === "done"
          ? Option.match(stringField(fields, "title"), {
              onNone: () => "Lesson proposed",
              onSome: (title) => `Proposed ${title}`,
            })
          : "Proposing a lesson",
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

const writeTools = new Set(["Write", "Edit", "MultiEdit", "NotebookEdit"]);

const PUBLISH_LESSON = "mcp__dojo__publish_lesson";
const GIVE_FEEDBACK = "mcp__dojo__give_feedback";
const PROPOSE_LESSON = "mcp__dojo__propose_lesson";

// The answer's first line names the lesson, as "Published lesson 1, <title>."; its warnings
// are the tutor's business.
function publishedOf(result: string | undefined): Option.Option<string> {
  const first = result?.split("\n", 1)[0] ?? "";
  return /^Published lesson \d+, .+\.$/.test(first)
    ? Option.some(first.slice(0, -1))
    : Option.none();
}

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
  return Option.map(insideDojo(root, path.value), (inside) => {
    const [first = "", second] = inside.toLowerCase().split(sep);
    return targetNamed(first, second);
  });
}

function targetNamed(first: string, second: string | undefined): Target {
  switch (first) {
    case "mission.md":
      return { _tag: "Mission" };
    case "resources.md":
      return { _tag: "Resources" };
    case "notes.md":
      return { _tag: "Notes" };
    case "learning-records":
      return { _tag: "Records" };
    case "reference":
      return { _tag: "References" };
    case ".dojo":
      return { _tag: "Progress" };
    case "lessons": {
      const number = /^(\d+)-/.exec(second ?? "")?.[1];
      return number === undefined ? { _tag: "Other" } : { _tag: "Lesson", number: Number(number) };
    }
    default:
      return { _tag: "Other" };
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
