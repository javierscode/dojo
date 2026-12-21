import { cn } from "@dojo/ui/lib/utils";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

export type MarkdownProps = {
  children: string;
  /** Renders a single paragraph's content alone, for a list item or a line of a tile. */
  inline?: boolean;
  className?: string;
};

/** GFM the tutor wrote; web links open in the system browser. */
export function Markdown({ children, inline = false, className }: MarkdownProps) {
  const markdown = (
    <ReactMarkdown
      remarkPlugins={REMARK_PLUGINS}
      components={inline ? INLINE_COMPONENTS : COMPONENTS}
    >
      {children}
    </ReactMarkdown>
  );
  return inline ? markdown : <div className={cn(PROSE, className)}>{markdown}</div>;
}

const REMARK_PLUGINS = [remarkGfm];

// Main opens a new window's web URL in the system browser and denies the window. Any other link
// would navigate the app away, so it renders as its text.
const Link: Components["a"] = ({ href, children }) =>
  href !== undefined && isWebUrl(href) ? (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="text-primary underline-offset-2 hover:underline"
    >
      {children}
    </a>
  ) : (
    <>{children}</>
  );

const Code: Components["code"] = ({ className, children }) => (
  <code className={cn("rounded bg-muted px-1 font-mono text-[0.88em]", className)}>{children}</code>
);

const COMPONENTS: Components = { a: Link, code: Code };

const INLINE_COMPONENTS: Components = { ...COMPONENTS, p: ({ children }) => <>{children}</> };

const PROSE = cn(
  "[&_p]:my-3 [&>:first-child]:mt-0 [&>:last-child]:mb-0",
  "[&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-1",
  "[&_h1]:mt-6 [&_h1]:mb-3 [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:mt-6 [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-semibold [&_h3]:mt-4 [&_h3]:mb-2 [&_h3]:font-semibold",
  "[&_blockquote]:border-l-2 [&_blockquote]:pl-4 [&_blockquote]:text-muted-foreground",
  "[&_pre]:my-3 [&_pre]:overflow-auto [&_pre]:rounded-md [&_pre]:bg-muted [&_pre]:p-3 [&_pre_code]:bg-transparent [&_pre_code]:p-0",
  "[&_table]:my-3 [&_td]:border [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:px-2 [&_th]:py-1",
);

function isWebUrl(href: string): boolean {
  const protocol = URL.parse(href)?.protocol;
  return protocol === "http:" || protocol === "https:";
}
