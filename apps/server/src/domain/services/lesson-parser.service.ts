import type { Code, Nodes, RootContent, Yaml } from "mdast";
import { WebUrl } from "@dojo/api-schema";
import { Array as Arr, Cause, Exit, Option, Order, Schema, SchemaIssue } from "effect";
import { type Document, isMap, isScalar, isSeq, parseDocument, type YAMLError } from "yaml";
import {
  type Block,
  CodeBlock,
  CustomBlock,
  FreeformBlock,
  FreeformMode,
  ProseBlock,
  QuizBlock,
} from "@/domain/entities/block.entity";
import { LessonFrontmatter } from "@/domain/entities/lesson-frontmatter.entity";
import { BlockId } from "@/domain/value-objects/block-id.vo";
import {
  type ContractIssue,
  type ContractResult,
  Issues,
  verdict,
} from "@/domain/value-objects/contract-result.vo";
import { lineAfter, lineOf, parseMarkdown, sourceOf } from "./markdown.service";

export interface LessonContext {
  readonly hasEarlierLessons: boolean;
  /** The slugs of the Dojo's references, which a lesson may link to. */
  readonly references: ReadonlyArray<string>;
  /** The URL of the resource marked (primary) in RESOURCES.md, which primarySource must name. */
  readonly primarySourceUrl?: string;
}

export interface ParsedLesson {
  readonly frontmatter: LessonFrontmatter;
  readonly blocks: ReadonlyArray<Block>;
  /** What the tutor should improve, though the lesson may still be published. */
  readonly warnings: ReadonlyArray<ContractIssue>;
}

/** A lesson file checked against the spec: its parts, or its issues beside the warnings found. */
export type LessonResult =
  | { readonly _tag: "Valid"; readonly value: ParsedLesson }
  | {
      readonly _tag: "Issues";
      readonly issues: Arr.NonEmptyReadonlyArray<ContractIssue>;
      readonly warnings: ReadonlyArray<ContractIssue>;
    };

export interface LessonDraft {
  readonly frontmatter: Option.Option<LessonFrontmatter>;
  readonly blocks: ReadonlyArray<Block>;
}

/** Checks a lesson file against every rule of the spec: its parts, or its issues; warnings either way. */
export const parse = (text: string, context: LessonContext): LessonResult => {
  const root = parseMarkdown(text);
  const [first, ...rest] = root.children;
  const frontmatter =
    first?.type === "yaml"
      ? frontmatterOf(first, context.primarySourceUrl)
      : Issues<LessonFrontmatter>([{ line: 1, message: MISSING_FRONTMATTER }]);
  const pieces = piecesOf(text, first?.type === "yaml" ? rest : root.children);

  const issues: Array<ContractIssue> = pieces.flatMap((piece) => piece.issues);
  const warnings = pieces.flatMap((piece) => piece.warnings);
  const retrieval = pieces.filter(
    (piece) => piece.info?.type === "quiz" || piece.info?.type === "freeform",
  );
  const [firstRetrieval] = retrieval;
  if (firstRetrieval === undefined)
    issues.push({
      line: lineAfter(root),
      message: "A lesson needs at least one retrieval block: a quiz or a freeform.",
    });
  else if (context.hasEarlierLessons && firstRetrieval.info?.warmup === false)
    issues.push({
      line: firstRetrieval.line,
      message: `The Dojo has earlier lessons, so the first retrieval block, ${firstRetrieval.info.id ?? firstRetrieval.info.type}, needs warmup.`,
    });

  const ids = new Set<string>();
  for (const piece of pieces) {
    const id = piece.info?.id;
    if (id === undefined) continue;
    if (ids.has(id))
      issues.push({
        line: piece.line,
        message: `Another block already has id=${id}. Each id is unique within the lesson.`,
      });
    ids.add(id);
  }

  const existing = new Set(context.references.map((slug) => `../reference/${slug}.md`));
  for (const link of pieces.flatMap((piece) => piece.referenceLinks))
    if (!existing.has(link.url.split("#")[0] ?? ""))
      issues.push({
        line: link.line,
        message: `${link.url} doesn't exist. Write the reference first, or remove the link.`,
      });

  if (frontmatter._tag === "Issues")
    return {
      _tag: "Issues",
      issues: Arr.sort(Arr.appendAll(frontmatter.issues, issues), BY_LINE),
      warnings,
    };
  const result = verdict(issues, () => ({
    frontmatter: frontmatter.value,
    blocks: pieces.flatMap((piece) => piece.block ?? []),
    warnings,
  }));
  return result._tag === "Issues" ? { ...result, warnings } : result;
};

/**
 * The parts of a lesson the tutor is still writing, keeping only the blocks whose fence closed.
 * Prose after the last fence may still grow, so it counts only once the text is `complete`.
 */
export const parseDraft = (
  text: string,
  options: { readonly complete?: boolean } = {},
): LessonDraft => {
  const [first, ...rest] = parseMarkdown(text).children;
  // Until the frontmatter closes, its lines read as Markdown, not as blocks.
  if (first?.type !== "yaml") return { frontmatter: Option.none(), blocks: [] };
  const frontmatter = frontmatterOf(first);
  return {
    frontmatter: frontmatter._tag === "Valid" ? Option.some(frontmatter.value) : Option.none(),
    blocks: piecesOf(text, rest).flatMap((piece) =>
      piece.block !== undefined &&
      (piece.closed || (options.complete === true && piece.block._tag === "ProseBlock"))
        ? [piece.block]
        : [],
    ),
  };
};

const MISSING_FRONTMATTER =
  'A lesson starts with its frontmatter between "---" lines: title, objective, duration and primarySource.';

type BlockType = "quiz" | "freeform" | "custom";

const BLOCK_TYPES: ReadonlyArray<BlockType> = ["quiz", "freeform", "custom"];

interface Info {
  readonly type: BlockType;
  readonly id: string | undefined;
  readonly warmup: boolean;
  readonly answer: boolean;
}

/** One block of the lesson as read, with what is wrong with it on its own. */
interface Piece {
  readonly line: number;
  /** Whether its end is already written: a closing fence, or a fence after prose. */
  readonly closed: boolean;
  readonly block: Block | undefined;
  /** For a quiz, freeform or custom block, what its info string says, even when its body fails. */
  readonly info: Info | undefined;
  readonly issues: ReadonlyArray<ContractIssue>;
  readonly warnings: ReadonlyArray<ContractIssue>;
  readonly referenceLinks: ReadonlyArray<{ readonly url: string; readonly line: number }>;
}

// Splits the lesson's body into fences and the runs of Markdown between them, and reads each.
function piecesOf(text: string, nodes: ReadonlyArray<RootContent>): ReadonlyArray<Piece> {
  const pieces: Array<Piece> = [];
  let prose: Array<RootContent> = [];
  const flushProse = (closed: boolean) => {
    if (Arr.isArrayNonEmpty(prose)) pieces.push(prosePiece(text, prose, closed));
    prose = [];
  };
  for (const node of nodes) {
    if (node.type === "code" && isFence(text, node) && node.lang !== "mermaid") {
      flushProse(true);
      pieces.push(fencePiece(text, node));
    } else prose.push(node);
  }
  flushProse(false);
  return pieces;
}

function prosePiece(
  text: string,
  nodes: Arr.NonEmptyReadonlyArray<RootContent>,
  closed: boolean,
): Piece {
  const issues: Array<ContractIssue> = [];
  const referenceLinks: Array<{ url: string; line: number }> = [];
  const visit = (node: Nodes) => {
    // A nested fence stays prose, which reaches the learner whole, answers included.
    if (node.type === "code" && checkInfo(node, issues) !== undefined)
      issues.push({
        line: lineOf(node),
        message: `A ${node.lang} block goes at the top level, not inside a list or quote.`,
      });
    if ((node.type === "link" || node.type === "definition") && isReferenceLink(node.url))
      referenceLinks.push({ url: node.url, line: lineOf(node) });
    if ("children" in node) for (const child of node.children) visit(child);
  };
  for (const node of nodes) visit(node);
  return {
    line: lineOf(nodes[0]),
    closed,
    block: new ProseBlock({ markdown: sourceOf(text, nodes) }),
    info: undefined,
    issues,
    warnings: [],
    referenceLinks,
  };
}

function fencePiece(text: string, node: Code): Piece {
  const line = lineOf(node);
  const closed = isClosed(text, node);
  const issues = [...fenceIssues(text, node, closed)];
  const info = checkInfo(node, issues);
  const base = { line, closed, info, warnings: [], referenceLinks: [] };
  if (info === undefined)
    return {
      ...base,
      block: new CodeBlock({ language: node.lang ?? "text", code: node.value }),
      issues,
    };

  const id = info.id === undefined ? undefined : BlockId.make(info.id);
  if (info.type === "custom") {
    if (node.value.trim() === "")
      issues.push({ line, message: "A custom block's body is its HTML." });
    return {
      ...base,
      block:
        id === undefined
          ? undefined
          : new CustomBlock({ id, answer: info.answer, html: node.value }),
      issues,
    };
  }

  const referenceLinks = referenceLinksIn(node.value, line + 1);
  if (info.type === "quiz") {
    const body = bodyOf(QuizBody, "quiz", node, issues);
    const warnings: Array<ContractIssue> = [];
    if (body !== undefined) {
      const correct = body.options.filter((option) => option.correct === true).length;
      if (correct !== 1)
        issues.push({
          line,
          message: `A quiz has exactly one correct option, and this one has ${correct}.`,
        });
      if (unevenLengths(body.options.map((option) => [...option.text].length)))
        warnings.push({
          line,
          message: "Quiz options have clearly different lengths. Make them similar.",
        });
    }
    return {
      ...base,
      block:
        body === undefined || id === undefined
          ? undefined
          : new QuizBlock({
              id,
              warmup: info.warmup,
              question: body.question,
              attempts: body.attempts ?? 1,
              options: body.options.map((option) => ({
                text: option.text,
                correct: option.correct ?? false,
                explanation: Option.fromUndefinedOr(option.explanation),
              })),
              explanation: Option.fromUndefinedOr(body.explanation),
            }),
      issues,
      warnings,
      referenceLinks,
    };
  }

  const body = bodyOf(FreeformBody, "freeform", node, issues);
  return {
    ...base,
    block:
      body === undefined || id === undefined
        ? undefined
        : new FreeformBlock({
            id,
            warmup: info.warmup,
            mode: body.mode,
            language: Option.fromUndefinedOr(body.language),
            prompt: body.prompt,
            solution: body.solution,
          }),
    issues,
    referenceLinks,
  };
}

// An indented code block is Markdown inside prose; only ``` and ~~~ fences are blocks.
function isFence(text: string, node: Code): boolean {
  return /^ {0,3}(`{3,}|~{3,})/.test(text.slice(node.position?.start.offset ?? 0));
}

// CommonMark runs an unclosed fence to the end of the text, so a fence is closed only when its
// last line is a fence of the same character, at least as long as the opening one.
function isClosed(text: string, node: Code): boolean {
  const { opening, lines } = fenceLinesOf(text, node);
  if (opening === undefined || lines.length < 2) return false;
  const closing = new RegExp(`^ {0,3}\\${opening[0]}{${opening.length},}[ \\t]*$`);
  return closing.test(lines.at(-1) ?? "");
}

// A fence inside the body that is as long as the outer one ends the block at its own closing line,
// so the rest of the block turns into Markdown and the Markdown after it into code.
function fenceIssues(text: string, node: Code, closed: boolean): ReadonlyArray<ContractIssue> {
  const line = lineOf(node);
  const { opening = "```", lines } = fenceLinesOf(text, node);
  const marker = opening.charAt(0);
  // A backtick fence's info string can't hold a backtick, so such a line opens nothing.
  const inner = new RegExp(
    `^ {0,3}\\${marker}{${opening.length},}${marker === "`" ? "[^`]*$" : ""}`,
  );
  const issues: Array<ContractIssue> = (closed ? lines.slice(1, -1) : lines.slice(1)).flatMap(
    (bodyLine, index) =>
      inner.test(bodyLine)
        ? [
            {
              line: line + 1 + index,
              message: `The block on line ${line} holds a fence, so the inner fence's closing line ends the block early. Open and close the block with ${marker.repeat(opening.length + 1)}.`,
            },
          ]
        : [],
  );
  if (!closed)
    issues.push({
      line,
      message: `This fence never closes. End the block with a line of ${opening}.`,
    });
  return issues;
}

function fenceLinesOf(
  text: string,
  node: Code,
): { readonly opening: string | undefined; readonly lines: ReadonlyArray<string> } {
  const lines = text.slice(node.position?.start.offset, node.position?.end.offset).split("\n");
  return { opening: /^ {0,3}(`{3,}|~{3,})/.exec(lines[0] ?? "")?.[1], lines };
}

// Reads the info string, adding an issue for each word it shouldn't hold. Gives the info of a
// quiz, freeform or custom block, and nothing for any other fence.
function checkInfo(node: Code, issues: Array<ContractIssue>): Info | undefined {
  const line = lineOf(node);
  const type = BLOCK_TYPES.find((known) => known === node.lang);
  let id: string | undefined;
  let idWritten = false;
  let warmup = false;
  let answer = false;
  for (const word of (node.meta ?? "").split(/\s+/).filter((word) => word !== "")) {
    if (word.startsWith("id=")) {
      const value = word.slice("id=".length);
      if (type === undefined)
        issues.push({ line, message: "Only quiz, freeform and custom blocks take an id." });
      else if (idWritten) issues.push({ line, message: "A block has one id." });
      else if (!Schema.is(BlockId)(value))
        issues.push({
          line,
          message: `${word} isn't an id. An id holds only letters, digits, dashes and underscores.`,
        });
      else id = value;
      idWritten = true;
    } else if (word === "warmup") {
      if (type === "quiz" || type === "freeform") warmup = true;
      else issues.push({ line, message: "Only quiz and freeform blocks take warmup." });
    } else if (word === "answer") {
      if (type === "custom") answer = true;
      else issues.push({ line, message: "Only custom blocks take answer." });
    } else
      issues.push({
        line,
        message: `${word} doesn't go in the info string, which holds only the type, id=<id>, warmup and answer. Put it in the body.`,
      });
  }
  if (type === undefined) return undefined;
  if (!idWritten)
    issues.push({ line, message: `A ${type} block needs id=<id> in its info string.` });
  return { type, id, warmup, answer };
}

const QuizBody = Schema.Struct({
  question: Schema.NonEmptyString,
  attempts: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))),
  options: Schema.Array(
    Schema.Struct({
      text: Schema.NonEmptyString,
      correct: Schema.optionalKey(Schema.Boolean),
      explanation: Schema.optionalKey(Schema.String),
    }),
  ).check(Schema.isMinLength(2)),
  explanation: Schema.optionalKey(Schema.String),
});

const FreeformBody = Schema.Struct({
  mode: FreeformMode,
  language: Schema.optionalKey(Schema.NonEmptyString),
  prompt: Schema.NonEmptyString,
  solution: Schema.NonEmptyString,
});

const BODY_FIELDS: Record<"quiz" | "freeform", string> = {
  quiz: "question, options, and optionally attempts and explanation",
  freeform: "mode, prompt, solution, and optionally language",
};

const formatIssue = SchemaIssue.makeFormatterStandardSchemaV1();

// Decodes a YAML body with its type's schema, adding an issue on the body line each failure
// points at, or on the fence's line when the failure is about the body as a whole.
function bodyOf<S extends Schema.Codec<unknown, unknown>>(
  schema: S,
  type: "quiz" | "freeform",
  node: Code,
  issues: Array<ContractIssue>,
): S["Type"] | undefined {
  const fenceLine = lineOf(node);
  const lineAt = (offset: number) =>
    fenceLine + 1 + (node.value.slice(0, offset).match(/\n/g)?.length ?? 0);
  const document = parseDocument(node.value);
  const [error] = document.errors;
  if (error !== undefined) {
    issues.push({
      line: fenceLine + (error.linePos?.[0].line ?? 1),
      message: `The ${type}'s body isn't valid YAML: ${reasonOf(error)}.`,
    });
    return undefined;
  }
  if (!isMap(document.contents)) {
    issues.push({
      line: fenceLine,
      message: `A ${type}'s body is YAML: ${BODY_FIELDS[type]}.`,
    });
    return undefined;
  }
  const decoded = Schema.decodeUnknownExit(schema)(document.toJS(), {
    errors: "all",
    onExcessProperty: "error",
  });
  if (Exit.isSuccess(decoded)) return decoded.value;
  const failure = Cause.findErrorOption(decoded.cause);
  if (Option.isNone(failure)) throw Cause.squash(decoded.cause);
  for (const { path, message } of formatIssue(failure.value.issue).issues) {
    const keys = (path ?? []).map((segment) =>
      typeof segment === "object" ? segment.key : segment,
    );
    issues.push({
      line: lineOfPath(document, keys, fenceLine, lineAt),
      message: `The ${type}'s ${pathText(keys)}: ${message}.`,
    });
  }
  return undefined;
}

// The line of the deepest key or item along `path` that the body holds.
function lineOfPath(
  document: Document,
  path: ReadonlyArray<PropertyKey>,
  fenceLine: number,
  lineAt: (offset: number) => number,
): number {
  let node: unknown = document.contents;
  let line = fenceLine;
  for (const key of path) {
    if (isMap(node)) {
      const pair = node.items.find((item) => isScalar(item.key) && item.key.value === key);
      if (pair === undefined || !isScalar(pair.key)) break;
      line = lineAt(pair.key.range?.[0] ?? 0);
      node = pair.value;
    } else if (isSeq(node) && typeof key === "number") {
      const item: unknown = node.items[key];
      if (!isMap(item) && !isScalar(item) && !isSeq(item)) break;
      line = lineAt(item.range?.[0] ?? 0);
      node = item;
    } else break;
  }
  return line;
}

function pathText(path: ReadonlyArray<PropertyKey>): string {
  return path
    .map((key, index) =>
      typeof key === "number" ? `[${key}]` : `${index === 0 ? "" : "."}${String(key)}`,
    )
    .join("");
}

// Uneven lengths give the answer away: the longest option is usually the right one.
function unevenLengths(lengths: ReadonlyArray<number>): boolean {
  const shortest = Math.min(...lengths);
  const longest = Math.max(...lengths);
  return longest > 2 * shortest && longest - shortest >= 20;
}

function isReferenceLink(url: string): boolean {
  return url.startsWith("../reference/");
}

// A quiz or freeform body is YAML whose strings are Markdown, so its links are found by their
// shape rather than by parsing each string.
function referenceLinksIn(
  body: string,
  firstLine: number,
): ReadonlyArray<{ readonly url: string; readonly line: number }> {
  return body.split("\n").flatMap((text, index) =>
    [...text.matchAll(/\]\((\.\.\/reference\/[^)\s]*)/g)].map((match) => ({
      url: match[1] ?? "",
      line: firstLine + index,
    })),
  );
}

function frontmatterOf(yaml: Yaml, primarySourceUrl?: string): ContractResult<LessonFrontmatter> {
  const opening = lineOf(yaml);
  const document = parseDocument(yaml.value);
  const [error] = document.errors;
  if (error !== undefined) {
    return Issues([
      {
        line: opening + (error.linePos?.[0].line ?? 1),
        message: `The frontmatter isn't valid YAML: ${reasonOf(error)}.`,
      },
    ]);
  }
  const contents = document.contents;
  if (contents !== null && !isMap(contents))
    return Issues([{ line: opening, message: MISSING_FRONTMATTER }]);

  const lineAt = (offset: number) =>
    opening + 1 + (yaml.value.slice(0, offset).match(/\n/g)?.length ?? 0);
  const issues: Array<ContractIssue> = [];
  const fields = new Map<string, { readonly node: unknown; readonly line: number }>();
  for (const pair of contents?.items ?? []) {
    const key = isScalar(pair.key) ? String(pair.key.value) : "";
    const line = lineAt(isScalar(pair.key) ? (pair.key.range?.[0] ?? 0) : 0);
    if (!FRONTMATTER_KEYS.includes(key))
      issues.push({
        line,
        message: "The frontmatter holds only title, objective, duration and primarySource.",
      });
    else fields.set(key, { node: pair.value, line });
  }

  const field = <A>(key: string, read: (node: unknown) => A | undefined, message: string) => {
    const found = fields.get(key);
    const value = found === undefined ? undefined : read(found.node);
    if (value === undefined) issues.push({ line: found?.line ?? opening, message });
    return value;
  };
  const title = field("title", textOf, "The frontmatter needs title, the lesson's name.");
  const objective = field(
    "objective",
    textOf,
    "The frontmatter needs objective, what the learner will be able to do after the lesson.",
  );
  const duration = field(
    "duration",
    (node) => {
      const value = isScalar(node) ? node.value : undefined;
      return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : undefined;
    },
    "The frontmatter needs duration, the estimated minutes as a whole number.",
  );
  const source = fields.get("primarySource")?.node;
  const sourceTitle = isMap(source) ? textOf(source.get("title", true)) : undefined;
  const url = isMap(source) ? source.get("url", true) : undefined;
  const sourceUrl = textOf(url);
  if (sourceTitle === undefined || sourceUrl === undefined)
    issues.push({
      line: fields.get("primarySource")?.line ?? opening,
      message: "The frontmatter needs primarySource, with title and url.",
    });
  else if (!Schema.is(WebUrl)(sourceUrl))
    issues.push({
      line: lineAt(isScalar(url) ? (url.range?.[0] ?? 0) : 0),
      message: "primarySource's url is a web page, starting with http:// or https://.",
    });
  else if (primarySourceUrl !== undefined && sourceUrl !== primarySourceUrl)
    issues.push({
      line: opening,
      message: `primarySource must be the resource marked (primary) in RESOURCES.md: ${primarySourceUrl}.`,
    });

  // Every field has been checked by now, so decoding them only builds the entity.
  return verdict(issues, () =>
    Schema.decodeUnknownSync(LessonFrontmatter)({
      title,
      objective,
      duration,
      primarySource: { title: sourceTitle, url: sourceUrl },
    }),
  );
}

const FRONTMATTER_KEYS: ReadonlyArray<string> = ["title", "objective", "duration", "primarySource"];

function textOf(node: unknown): string | undefined {
  const value = isScalar(node) ? node.value : undefined;
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

// yaml's message names a line and column counted from the YAML's own start, and quotes the
// source after it; the issue's line already says where.
function reasonOf(error: YAMLError): string {
  return (error.message.split("\n")[0] ?? "").replace(/ at line \d+, column \d+:?$/, "");
}

const BY_LINE = Order.mapInput(Order.Number, (issue: ContractIssue) => issue.line);
