import { WebUrl } from "@dojo/api-schema";
import * as Schema from "effect/Schema";
import type { ReactNode } from "react";
import { useOpenExternalLink } from "../../../application/mutations/app/use-open-external-link.mutation";

export type ExternalLinkProps = { href: string; className?: string; children: ReactNode };

/** A link to the web, opened in the system browser; any other target shows as its text. */
export function ExternalLink({ href, className, children }: ExternalLinkProps) {
  const open = useOpenExternalLink();
  // Following any other link would navigate the app's own window away.
  if (!isWebUrl(href)) return <>{children}</>;
  return (
    <a
      href={href}
      className={className}
      onClick={(event) => {
        event.preventDefault();
        open.mutate(href);
      }}
    >
      {children}
    </a>
  );
}

// The same rule main checks the tutor's links with, so a link it accepts always opens.
const isWebUrl = Schema.is(WebUrl);
