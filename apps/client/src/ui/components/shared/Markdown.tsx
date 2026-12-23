import { cn } from "@dojo/ui/lib/utils";
import { Link as RouterLink, useParams } from "@tanstack/react-router";
import type { ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import { ExternalLink } from "./ExternalLink";

export type MarkdownProps = {
  children: string;
  /** Renders a single paragraph's content alone, for a list item or a line of a tile. */
  inline?: boolean;
  /** The Markdown is a reference's, so a link to `<slug>.md` opens the reference beside it. */
  inReference?: boolean;
  className?: string;
};

/**
 * GFM the tutor wrote; web links open in the system browser, and a relative link to a reference
 * opens it in the reader.
 */
export function Markdown({
  children,
  inline = false,
  inReference = false,
  className,
}: MarkdownProps) {
  const markdown = (
    <ReactMarkdown
      remarkPlugins={REMARK_PLUGINS}
      components={inline ? INLINE_COMPONENTS : inReference ? REFERENCE_COMPONENTS : COMPONENTS}
    >
      {children}
    </ReactMarkdown>
  );
  return inline ? markdown : <div className={cn(PROSE, className)}>{markdown}</div>;
}

// A learning record that breaks its contract still shows as Markdown, and its frontmatter would
// read as a rule and a heading.
const REMARK_PLUGINS = [remarkGfm, remarkFrontmatter];

const LINK = "text-primary underline-offset-2 hover:underline";

function linkTo(referenceLinks: ReadonlyArray<RegExp>): NonNullable<Components["a"]> {
  return function Link({ href, children }) {
    if (href === undefined) return <>{children}</>;
    // The reader opens a reference at its top, so an anchor into it changes nothing.
    const path = href.split("#", 1)[0] ?? "";
    const slug = referenceLinks.map((pattern) => pattern.exec(path)?.[1]).find(Boolean);
    return slug === undefined ? (
      <ExternalLink href={href} className={LINK}>
        {children}
      </ExternalLink>
    ) : (
      <ReferenceLink slug={slug}>{children}</ReferenceLink>
    );
  };
}

// Lessons sit in `lessons/` and link to `../reference/<slug>.md`; a file at the Dojo's root would
// write `reference/<slug>.md`. The reader decides whether the slug names a reference.
const REFERENCE_LINK = /^(?:\.{1,2}\/)?reference\/([^/]+)\.md$/;

// References share a folder, so one links to another as `<slug>.md`. Anywhere else that names a
// file beside the one being read, which isn't a reference. A colon would make it a URL scheme.
const SIBLING_REFERENCE_LINK = /^(?:\.\/)?([^/:]+)\.md$/;

function ReferenceLink({ slug, children }: { slug: string; children: ReactNode }) {
  const { dojoId } = useParams({ strict: false });
  if (dojoId === undefined) return <>{children}</>;
  return (
    <RouterLink to="/dojos/$dojoId/references/$slug/" params={{ dojoId, slug }} className={LINK}>
      {children}
    </RouterLink>
  );
}

const Code: Components["code"] = ({ className, children }) => (
  <code className={cn("rounded bg-muted px-1 font-mono text-[0.88em]", className)}>{children}</code>
);

const COMPONENTS: Components = { a: linkTo([REFERENCE_LINK]), code: Code };

const INLINE_COMPONENTS: Components = { ...COMPONENTS, p: ({ children }) => <>{children}</> };

const REFERENCE_COMPONENTS: Components = {
  ...COMPONENTS,
  a: linkTo([REFERENCE_LINK, SIBLING_REFERENCE_LINK]),
};

const PROSE = cn(
  "[&_p]:my-3 [&>:first-child]:mt-0 [&>:last-child]:mb-0",
  "[&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-1",
  "[&_h1]:mt-6 [&_h1]:mb-3 [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:mt-6 [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-semibold [&_h3]:mt-4 [&_h3]:mb-2 [&_h3]:font-semibold",
  "[&_blockquote]:border-l-2 [&_blockquote]:pl-4 [&_blockquote]:text-muted-foreground",
  "[&_pre]:my-3 [&_pre]:overflow-auto [&_pre]:rounded-md [&_pre]:bg-muted [&_pre]:p-3 [&_pre_code]:bg-transparent [&_pre_code]:p-0",
  "[&_table]:my-3 [&_td]:border [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:px-2 [&_th]:py-1",
);
