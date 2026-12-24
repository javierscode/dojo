import type { Yaml } from "mdast";
import { Option } from "effect";
import { isMap, isScalar, parseDocument } from "yaml";
import {
  type ContractIssue,
  type ContractResult,
  verdict,
} from "@/domain/value-objects/contract-result.vo";
import { lineAfter, lineOf, parseMarkdown, plainTextOf, sourceOf } from "./markdown.service";

export type LearningRecordKind = "understood" | "prior" | "corrected" | "mission";

export interface LearningRecordContent {
  readonly number: number;
  readonly kind: LearningRecordKind;
  readonly lesson: Option.Option<number>;
  readonly supersedes: Option.Option<number>;
  readonly title: string;
  readonly body: string;
}

const KINDS: ReadonlyArray<LearningRecordKind> = ["understood", "prior", "corrected", "mission"];

// What the learner understood or got corrected on happened in a lesson; what they already knew
// and a change of mission may come from the mission interview.
const NEEDS_LESSON: ReadonlySet<LearningRecordKind> = new Set(["understood", "corrected"]);

/** Checks a learning record against its contract; `existing` holds the numbers on disk. */
export const learningRecordContract = (input: {
  readonly text: string;
  readonly fileName: string;
  readonly existing: ReadonlyArray<number>;
}): ContractResult<LearningRecordContent> => {
  const issues: Array<ContractIssue> = [];
  const number = learningRecordNumberOf(input.fileName);
  if (number === undefined)
    issues.push({
      line: 1,
      message: "A learning record's file is named NNNN-<slug>.md, as in 0007-asignar-un-string.md.",
    });

  const root = parseMarkdown(input.text);
  const [first, ...rest] = root.children;
  const frontmatter = first?.type === "yaml" ? first : undefined;
  if (frontmatter === undefined)
    issues.push({
      line: 1,
      message:
        'A learning record starts with its frontmatter between "---" lines: kind, lesson and supersedes.',
    });
  const fields =
    frontmatter === undefined
      ? undefined
      : fieldsOf(frontmatter, { number, existing: input.existing }, issues);

  const [heading, ...body] = frontmatter === undefined ? root.children : rest;
  const title = heading?.type === "heading" && heading.depth === 1 ? heading : undefined;
  if (title === undefined)
    issues.push({
      line: heading === undefined ? lineAfter(root) : lineOf(heading),
      message: 'A learning record has a "# " heading after its frontmatter: its title.',
    });
  const titleText = title === undefined ? "" : plainTextOf(title).trim();
  if (title !== undefined && titleText === "")
    issues.push({
      line: lineOf(title),
      message: 'A learning record\'s "# " heading holds its title.',
    });
  const bodyText = sourceOf(input.text, body);
  if (title !== undefined && bodyText === "")
    issues.push({
      line: lineOf(title),
      message: "A learning record says what the learner showed under its title.",
    });

  return verdict(issues, () => ({
    number: number ?? 0,
    kind: fields?.kind ?? "understood",
    lesson: fields?.lesson ?? Option.none(),
    supersedes: fields?.supersedes ?? Option.none(),
    title: titleText,
    body: bodyText,
  }));
};

/** The number a learning record's file name gives it, if the name is `NNNN-<slug>.md`. */
export function learningRecordNumberOf(fileName: string): number | undefined {
  const digits = /^(\d{4})-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/.exec(fileName)?.[1];
  const number = Number(digits);
  return digits === undefined || number === 0 ? undefined : number;
}

// Reads kind, lesson and supersedes, adding an issue for each that breaks a rule. Lines count
// from the opening "---".
function fieldsOf(
  frontmatter: Yaml,
  record: { readonly number: number | undefined; readonly existing: ReadonlyArray<number> },
  issues: Array<ContractIssue>,
):
  | {
      readonly kind: LearningRecordKind;
      readonly lesson: Option.Option<number>;
      readonly supersedes: Option.Option<number>;
    }
  | undefined {
  const opening = lineOf(frontmatter);
  const document = parseDocument(frontmatter.value);
  const contents = document.contents;
  if (document.errors.length > 0 || (contents !== null && !isMap(contents))) {
    issues.push({
      line: opening,
      message:
        "A learning record's frontmatter is YAML: kind, lesson and supersedes, one per line.",
    });
    return undefined;
  }
  const lineAt = (offset: number) =>
    opening + 1 + (frontmatter.value.slice(0, offset).match(/\n/g)?.length ?? 0);
  const values = new Map<string, { readonly value: unknown; readonly line: number }>();
  for (const pair of contents?.items ?? []) {
    const key = isScalar(pair.key) ? String(pair.key.value) : "";
    const line = lineAt(isScalar(pair.key) ? (pair.key.range?.[0] ?? 0) : 0);
    if (key !== "kind" && key !== "lesson" && key !== "supersedes") {
      issues.push({
        line,
        message: "A learning record's frontmatter holds only kind, lesson and supersedes.",
      });
      continue;
    }
    values.set(key, { value: isScalar(pair.value) ? pair.value.value : pair.value, line });
  }

  const kindField = values.get("kind");
  const kind = KINDS.find((known) => known === kindField?.value);
  if (kind === undefined)
    issues.push({
      line: kindField?.line ?? opening,
      message: "A learning record's kind is understood, prior, corrected or mission.",
    });

  const lessonField = values.get("lesson");
  const lesson = Option.flatMap(Option.fromUndefinedOr(lessonField), ({ value }) =>
    positiveInteger(value),
  );
  if (lessonField !== undefined && Option.isNone(lesson))
    issues.push({
      line: lessonField.line,
      message: "A learning record's lesson is the number of the lesson it came from.",
    });
  else if (lessonField === undefined && kind !== undefined && NEEDS_LESSON.has(kind))
    issues.push({
      line: kindField?.line ?? opening,
      message: `${kind === "understood" ? "An" : "A"} ${kind} learning record names the lesson it came from: "lesson: <n>".`,
    });

  const supersedesField = values.get("supersedes");
  const supersedes = Option.flatMap(Option.fromUndefinedOr(supersedesField), ({ value }) =>
    positiveInteger(value),
  );
  const earlier = Option.exists(
    supersedes,
    (superseded) =>
      record.existing.includes(superseded) &&
      (record.number === undefined || superseded < record.number),
  );
  if (supersedesField !== undefined && !earlier)
    issues.push({
      line: supersedesField.line,
      message: `supersedes: ${String(supersedesField.value)} names no earlier learning record.`,
    });

  return kind === undefined ? undefined : { kind, lesson, supersedes };
}

function positiveInteger(value: unknown): Option.Option<number> {
  return typeof value === "number" && Number.isInteger(value) && value > 0
    ? Option.some(value)
    : Option.none();
}
